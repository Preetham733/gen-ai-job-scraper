import { Page } from 'playwright'
import { Job, ScraperResult } from '../types/job'

const LINKEDIN_URL = 'https://www.linkedin.com/jobs/ai-engineer-jobs-india'

export async function scrapeLinkedIn(page: Page): Promise<ScraperResult> {
  const errors: string[] = []
  let allJobs: Job[] = []

  try {
    console.log('Navigating to LinkedIn...')
    await page.goto(LINKEDIN_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

    console.log('Waiting for job cards...')
    await page.waitForSelector('div.base-search-card', { timeout: 15000 })

    // Scroll 3 times to load more jobs
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await page.waitForTimeout(2000)
      console.log(`Scroll ${i + 1}/3 complete`)
    }

    console.log('Extracting job data...')
    allJobs = await page.$$eval('a[href*="/jobs/view/"]', (cards) =>
      cards
        .map((card) => {
          const container = card.closest('div.base-search-card') ?? card.parentElement
          return {
            title:      container?.querySelector('h3')?.textContent?.trim() ?? '',
            company:    container?.querySelector('.base-search-card__subtitle')?.textContent?.trim() ?? '',
            location:   container?.querySelector('.job-search-card__location')?.textContent?.trim() ?? '',
            url:        (card as HTMLAnchorElement).href ?? '',
            postedDate: container?.querySelector('time')?.textContent?.trim() ?? '',
            experience: '',
            skills:     '',
            source:     'LinkedIn',
            appliedFlag: false,
          }
        })
        .filter((job) => job.title !== '')
    )

    console.log(`Found ${allJobs.length} job cards on page`)
    console.log(`LinkedIn scraping complete. Total: ${allJobs.length} jobs`)

  } catch (err: any) {
    const message = err?.message ?? 'Unknown error in LinkedIn scraper'
    console.error('[LinkedIn] Error:', message)
    errors.push(message)
  }

  return {
    source: 'LinkedIn',
    jobs: allJobs,
    scrapedAt: new Date().toISOString(),
    totalFound: allJobs.length,
    errors,
  }
}