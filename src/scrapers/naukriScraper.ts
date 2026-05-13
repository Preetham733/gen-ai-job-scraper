import { Page } from 'playwright'
import { Job, ScraperResult } from '../types/job'

const NAUKRI_URL = 'https://www.naukri.com/artificial-intelligence-jobs?jobAge=1&remote=1&experience=0,1'

async function extractJobCards(page: Page): Promise<Job[]> {
  return page.$$eval('div.srp-jobtuple-wrapper', (cards) =>
    cards.map((card) => ({
      title: card.querySelector('a.title')?.textContent?.trim() ?? '',
      company: card.querySelector('a.comp-name')?.textContent?.trim() ?? '',
      location: card.querySelector('.loc-wrap span')?.textContent?.trim() ?? '',
      experience: card.querySelector('.exp-wrap span')?.textContent?.trim() ?? '',
      skills: card.querySelector('.tags-gt')?.textContent?.trim() ?? '',
      url: (card.querySelector('a.title') as HTMLAnchorElement)?.href ?? '',
      postedDate: card.querySelector('.job-post-day')?.textContent?.trim() ?? '',
      source: 'Naukri',
      appliedFlag: false,
    }))
  )
}

function dedupeByUrl(jobs: Job[]): Job[] {
  const seen = new Set<string>()
  return jobs.filter((job) => {
    if (seen.has(job.url)) return false
    seen.add(job.url)
    return true
  })
}

function locationRank(location: string): number {
  const loc = location.toLowerCase()
  if (loc.includes('bangalore') || loc.includes('bengaluru')) return 0
  if (loc.includes('hyderabad')) return 1
  return 2
}

export async function scrapeNaukri(page: Page): Promise<ScraperResult> {
  const errors: string[] = []
  let allJobs: Job[] = []

  try {
    console.log('Navigating to Naukri...')
    await page.goto(NAUKRI_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

    console.log('Waiting for job cards...')
    await page.waitForSelector('div.srp-jobtuple-wrapper', { timeout: 15000 })

    const firstBatch = await extractJobCards(page)
    console.log(`Found ${firstBatch.length} job cards on page`)

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForFunction(
      (prevCount) => document.querySelectorAll('div.srp-jobtuple-wrapper').length > prevCount,
      firstBatch.length,
      { timeout: 5000 }
    ).catch(() => {}) // no new cards loaded — proceed with what we have

    const secondBatch = await extractJobCards(page)
    const deduped = dedupeByUrl([...firstBatch, ...secondBatch])
    deduped.sort((a, b) => locationRank(a.location) - locationRank(b.location))
    allJobs = deduped
    console.log(`Naukri scraping complete. Total: ${allJobs.length} jobs (deduplicated, sorted by city)`)

  } catch (err: any) {
    const message = err?.message ?? 'Unknown error in Naukri scraper'
    console.error('[Naukri] Error:', message)
    errors.push(message)
  }

  return {
    source: 'Naukri',
    jobs: allJobs,
    scrapedAt: new Date().toISOString(),
    totalFound: allJobs.length,
    errors,
  }
}
