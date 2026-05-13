import * as dotenv from 'dotenv'
import * as cron from 'node-cron'
import { chromium } from 'playwright'
import { scrapeNaukri } from './scrapers/naukriScraper'
import { scrapeLinkedIn } from './scrapers/linkedinScraper'
import { deduplicateJobs, filterQAJobs } from './utils/deduplicator'
import { saveJobsToExcel } from './utils/saveToExcel'
import { sendTelegramSummary } from './utils/telegramNotifier'

dotenv.config()

async function runDailyJobScraper(): Promise<void> {
  let browser: any = null

  try {
    console.log('=== TechifyNow Job Scraper Starting ===')
    console.log(`Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`)

    browser = await chromium.launch({
      headless: false,
      slowMo: 3000,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    })

    // Run Naukri with its own page
    const naukриPage = await context.newPage()
    const naukriResult = await scrapeNaukri(naukриPage)
    await naukриPage.close()

    // Run LinkedIn with its own page
    const linkedinPage = await context.newPage()
    const linkedinResult = await scrapeLinkedIn(linkedinPage)
    await linkedinPage.close()

    const allJobs = [...naukriResult.jobs, ...linkedinResult.jobs]
    console.log(`Total jobs before processing: ${allJobs.length}`)

    const uniqueJobs = deduplicateJobs(allJobs)
    const filteredJobs = filterQAJobs(uniqueJobs)

    const sourceRank = (src: string) => src === 'Naukri' ? 0 : 1
    const cityRank = (loc: string) => {
      const l = loc.toLowerCase()
      if (l.includes('bangalore') || l.includes('bengaluru')) return 0
      if (l.includes('hyderabad')) return 1
      return 2
    }
    // Sort: Naukri first, then LinkedIn — within each source: Bangalore → Hyderabad → others
    filteredJobs.sort((a, b) => {
      const srcDiff = sourceRank(a.source) - sourceRank(b.source)
      if (srcDiff !== 0) return srcDiff
      return cityRank(a.location) - cityRank(b.location)
    })

    if (filteredJobs.length === 0) {
      console.log('No jobs found this run.')
    } else {
      const filename = await saveJobsToExcel(filteredJobs)
      await sendTelegramSummary(filteredJobs, allJobs.length)
      console.log('=== Scrape Complete ===')
      console.log(`Naukri: ${naukriResult.totalFound} jobs | LinkedIn: ${linkedinResult.totalFound} jobs`)
      console.log(`After dedup: ${uniqueJobs.length} | After filter: ${filteredJobs.length}`)
      console.log(`Saved to: ${filename}`)
    }

  } catch (err: any) {
    console.error('Fatal error during scrape:', err?.message ?? err)
  } finally {
    if (browser) await browser.close()
  }
}

cron.schedule('0 9 * * *', () => {
  console.log('Running scheduled scrape at 9 AM...')
  runDailyJobScraper()
})

const runNow = process.argv.includes('--now')
if (runNow) {
  runDailyJobScraper()
} else {
  console.log('Scraper scheduled for 9 AM daily. Run with --now to trigger immediately.')
}