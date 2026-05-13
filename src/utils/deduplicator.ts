import { Job } from '../types/job'

// Why deduplication is necessary:
// We scrape from multiple sources — LinkedIn and Naukri may list the same job.
// Without deduplication, the same job appears twice in your Excel file.

// Array.filter() — creates a new array keeping only elements that pass a test
// Array.reduce() — loops through an array and builds up a single result (here a Map)

export function deduplicateJobs(jobs: Job[]): Job[] {
  const seenUrls = new Set<string>()
  const seenTitleCompany = new Set<string>()

  const unique = jobs.reduce<Job[]>((acc, job) => {
    const urlKey = job.url.split('?')[0].toLowerCase()
    const titleKey = `${job.title.toLowerCase()}|${job.company.toLowerCase()}`

    if (seenUrls.has(urlKey) || seenTitleCompany.has(titleKey)) {
      return acc
    }

    seenUrls.add(urlKey)
    seenTitleCompany.add(titleKey)
    acc.push(job)
    return acc
  }, [])

  console.log(
    `Removed ${jobs.length - unique.length} duplicates. Unique jobs remaining: ${unique.length}`
  )
  return unique
}

export function filterQAJobs(jobs: Job[]): Job[] {
  const keywords = [
    'artificial intelligence',
    'ai engineer',
    'gen ai',
    'generative ai',
    'llm',
    'prompt engineer',
    'machine learning',
    'ml engineer',
    'deep learning',
    'ai intern',
    'ml intern',
    'ai developer',
    'nlp',
    'computer vision',
    'data scientist',
    'intern',
    'fresher',
    'junior',
    'entry level',
    'trainee',
  ]

  const filtered = jobs.filter((job) =>
    keywords.some((keyword) => job.title.toLowerCase().includes(keyword))
  )

  console.log(
    `${filtered.length} jobs passed keyword filter out of ${jobs.length} total`
  )
  return filtered
}

export function filterFresherJobs(jobs: Job[]): Job[] {
  const fresherKeywords = [
    'intern',
    'fresher',
    'junior',
    'entry',
    'trainee',
    '0-1',
    '0 to 1',
    'graduate',
  ]

  const filtered = jobs.filter((job) => {
    const titleLower = job.title.toLowerCase()
    const expLower = job.experience.toLowerCase()
    return (
      fresherKeywords.some((k) => titleLower.includes(k)) ||
      fresherKeywords.some((k) => expLower.includes(k)) ||
      job.experience === '' ||
      job.experience === '0-1 Yrs'
    )
  })

  console.log(
    `${filtered.length} fresher/intern jobs out of ${jobs.length} total`
  )
  return filtered
}