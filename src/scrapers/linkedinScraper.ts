import { Page } from 'playwright'
import { Job, ScraperResult } from '../types/job'

const LINKEDIN_URL = 'https://www.linkedin.com/jobs/ai-engineer-jobs-india'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function locationRank(location: string): number {
  const loc = location.toLowerCase()
  if (loc.includes('bangalore') || loc.includes('bengaluru')) return 0
  if (loc.includes('hyderabad')) return 1
  return 2
}

// Selectors to try expanding collapsed sections
const EXPAND_BTNS = [
  'button.show-more-less-button--more',
  'button.show-more-less-button',
  'button[data-tracking-control-name*="show_more"]',
  '.jobs-description__footer-button',
]

// Selectors for the full description text (tried in order)
const DESC_SELECTORS = [
  '.show-more-less-html__markup',
  '.description__text--rich',
  '.description__text',
  '#job-details',
  '.decorated-job-posting__details',
]

async function readJobDescription(page: Page, url: string): Promise<string> {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector(DESC_SELECTORS.join(', '), { timeout: 8000 }).catch(() => {})

    // Click every "Show more / Read more" button to expand full JD
    for (const sel of EXPAND_BTNS) {
      const buttons = await page.$$(sel)
      for (const btn of buttons) {
        await btn.click().catch(() => {})
      }
    }
    await sleep(700) // let expanded content render

    // Read from whichever selector has content
    for (const sel of DESC_SELECTORS) {
      const text = await page.$eval(sel, (el) => el.textContent?.trim() ?? '').catch(() => '')
      if (text.length > 20) return text
    }
    return ''
  } catch {
    return ''
  }
}

// Returns a display label for Excel AND whether the job should be included.
// Logic: detect high-experience requirements FIRST (exclude), then look for entry-level signals (include).
function analyzeExperience(jd: string, jobTitle: string): { label: string; include: boolean } {
  const title = jobTitle.toLowerCase()

  // Title always wins — intern/fresher/trainee in the title → include regardless of JD
  if (/\b(intern(ship)?|fresher?|trainee)\b/.test(title)) {
    return { label: 'Internship / Fresher', include: true }
  }

  const text = jd.toLowerCase()

  // ── EXCLUDE: explicit high experience requirements (2+ years) ──────────────
  const highExpPatterns: RegExp[] = [
    // "2+ years of experience", "3 years experience", "5 years relevant experience"
    /\b([2-9]\d*)\s*\+?\s*years?\s*(?:of\s+)?(?:relevant\s+|work\s+|professional\s+|industry\s+)?experience/,
    // "2-4 years of experience" (range starting at 2+)
    /\b([2-9]\d*)\s*[-–]\s*\d+\s*years?\s*(?:of\s+)?(?:relevant\s+)?experience/,
    // "minimum 2 years", "minimum of 3 years"
    /(?:minimum|min\.?|at\s+least)\s+(?:of\s+)?\b([2-9]\d*)\s*years?/,
    // "experience: 2+ years", "experience required: 3 years"
    /experience\s*(?:required|needed)?\s*[:\-]\s*([2-9]\d*)\s*\+?\s*years?/,
    // "3 years experience required/preferred"
    /([2-9]\d*)\s*years?\s*(?:of\s+)?(?:relevant\s+)?experience\s*(?:required|preferred|needed|mandatory)/,
  ]
  for (const pattern of highExpPatterns) {
    const match = text.match(pattern)
    if (match) {
      return { label: `${match[1]}+ Yrs (filtered out)`, include: false }
    }
  }

  // ── INCLUDE: explicit entry-level / no-experience indicators ─────────────
  if (/\bintern(ship)?\b/.test(text)) return { label: 'Internship', include: true }
  if (/\bfresh(er)?s?\b/.test(text)) return { label: 'Fresher', include: true }
  if (/\b0\s*[-–]\s*1\s*years?\b|\bless\s+than\s+1\s*year/.test(text)) return { label: '0-1 Year', include: true }
  if (/\bentry[\s-]?level\b/.test(text)) return { label: 'Entry Level', include: true }
  if (/no\s+(?:prior\s+)?(?:work\s+)?experience\s+(?:required|needed)/.test(text)) return { label: 'No Exp Required', include: true }
  if (/\b0\s*years?\s*(?:of\s+)?(?:relevant\s+)?experience/.test(text)) return { label: '0 Year', include: true }

  // No clear signal found — exclude to avoid showing senior jobs
  return { label: 'Unclear (excluded)', include: false }
}

export async function scrapeLinkedIn(page: Page): Promise<ScraperResult> {
  const errors: string[] = []
  let allJobs: Job[] = []

  try {
    console.log('Navigating to LinkedIn...')
    await page.goto(LINKEDIN_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })

    console.log('Waiting for job cards...')
    await page.waitForSelector('div.base-search-card', { timeout: 15000 })

    // Scroll to load lazy-loaded cards
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await sleep(2000)
      console.log(`Scroll ${i + 1}/3 complete`)
    }

    const rawJobs: Job[] = await page.$$eval('a[href*="/jobs/view/"]', (cards) =>
      cards
        .map((card) => {
          const container = card.closest('div.base-search-card') ?? card.parentElement
          return {
            title:    container?.querySelector('h3')?.textContent?.trim() ?? '',
            company:  container?.querySelector('.base-search-card__subtitle')?.textContent?.trim() ?? '',
            location: container?.querySelector('.job-search-card__location')?.textContent?.trim() ?? '',
            url:      (card as HTMLAnchorElement).href ?? '',
            postedDate: container?.querySelector('time')?.getAttribute('datetime')
                        ?? container?.querySelector('time')?.textContent?.trim()
                        ?? '',
            experience:  '',
            skills:      '',
            source:      'LinkedIn',
            appliedFlag: false,
          }
        })
        .filter((job) => job.title !== '')
    )

    // Process Bangalore/Hyderabad first so early-exit still yields best results
    rawJobs.sort((a, b) => locationRank(a.location) - locationRank(b.location))
    console.log(`Found ${rawJobs.length} cards. Clicking "Show more" and reading full JDs...`)

    const included: Job[] = []

    for (let i = 0; i < rawJobs.length; i++) {
      const job = rawJobs[i]
      console.log(`[${i + 1}/${rawJobs.length}] ${job.title} @ ${job.company} (${job.location})`)

      const jd = await readJobDescription(page, job.url)
      const { label, include } = analyzeExperience(jd, job.title)

      job.experience = label
      if (include) included.push(job)
      else console.log(`  ↳ Skipped — ${label || 'no entry-level signal found'}`)

      await sleep(1200)
    }

    // Final sort: Bangalore → Hyderabad → other cities
    included.sort((a, b) => locationRank(a.location) - locationRank(b.location))
    allJobs = included

    const blr = allJobs.filter((j) => locationRank(j.location) === 0).length
    const hyd = allJobs.filter((j) => locationRank(j.location) === 1).length
    console.log(`LinkedIn complete: ${allJobs.length} entry-level jobs kept from ${rawJobs.length} total`)
    console.log(`  Bangalore: ${blr} | Hyderabad: ${hyd} | Other: ${allJobs.length - blr - hyd}`)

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
