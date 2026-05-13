import * as dotenv from 'dotenv'
import * as cron from 'node-cron'
import { chromium } from 'playwright'
import { scrapeNaukri } from './scrapers/naukriScraper'
import { scrapeLinkedIn } from './scrapers/linkedinScraper'
import { deduplicateJobs, filterQAJobs, filterFresherJobs } from './utils/deduplicator'
import { saveJobsToExcel } from './utils/saveToExcel'
import { sendTelegramSummary } from './utils/telegramNotifier'

dotenv.config()

async function runDailyJobScraper(): Promise<void> {
  let browser: any = null

  try {
    console.log('=== Gen AI Job Scraper Starting ===')
    console.log(`Timestamp: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`)

    browser = await chromium.launch({
      headless: false,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    })

    // Run Naukri with its own page
    const naukriPage = await context.newPage()
    const naukriResult = await scrapeNaukri(naukriPage)
    await naukriPage.close()

    // Run LinkedIn with its own page
    const linkedinPage = await context.newPage()
    const linkedinResult = await scrapeLinkedIn(linkedinPage)
    await linkedinPage.close()

    const allJobs = [...naukriResult.jobs, ...linkedinResult.jobs]
    console.log(`Total jobs before processing: ${allJobs.length}`)

    // Step 1 — Remove duplicates
    const uniqueJobs = deduplicateJobs(allJobs)

    // Step 2 — Keep only AI related jobs
    const filteredJobs = filterQAJobs(uniqueJobs)

    // Step 3 — Keep only fresher/intern/entry level jobs
    const fresherJobs = filterFresherJobs(filteredJobs)

    // Step 4 — Sort: Naukri first, then by city
    const sourceRank = (src: string) => src === 'Naukri' ? 0 : 1
    const cityRank = (loc: string) => {
      const l = loc.toLowerCase()
      if (l.includes('bangalore') || l.includes('bengaluru')) return 0
      if (l.includes('hyderabad')) return 1
      return 2
    }

    fresherJobs.sort((a, b) => {
      const srcDiff = sourceRank(a.source) - sourceRank(b.source)
      if (srcDiff !== 0) return srcDiff
      return cityRank(a.location) - cityRank(b.location)
    })

    if (fresherJobs.length === 0) {
      console.log('No fresher/intern AI jobs found this run.')
    } else {
      const filename = await saveJobsToExcel(fresherJobs)
      await sendTelegramSummary(fresherJobs, allJobs.length)
      console.log('=== Scrape Complete ===')
      console.log(`Naukri: ${naukriResult.totalFound} jobs | LinkedIn: ${linkedinResult.totalFound} jobs`)
      console.log(`After dedup: ${uniqueJobs.length} | After AI filter: ${filteredJobs.length} | After fresher filter: ${fresherJobs.length}`)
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