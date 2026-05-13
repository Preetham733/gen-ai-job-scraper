import { Job } from '../types/job'

// Why deduplication is necessary:
// We scrape from multiple sources — LinkedIn and Naukri may list the same job.
// Without deduplication, the same job appears twice in your Excel file.

// Array.filter() — creates a new array keeping only elements that pass a test
// Array.reduce() — loops through an array and builds up a single result (here a Map)

export function deduplicateJobs(jobs: Job[]): Job[] {
  const seenUrls = new Set<string>()
  const seenTitleCompany = new Set<string>()

  // Array.reduce() builds a clean array keeping only first occurrence of each job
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
]

  // We lowercase before matching so "QA" and "qa" and "Qa" all match the same keyword
  // Array.filter() keeps only jobs whose title contains at least one keyword
  const filtered = jobs.filter((job) =>
    keywords.some((keyword) => job.title.toLowerCase().includes(keyword))
  )

  console.log(
    `${filtered.length} jobs passed QA keyword filter out of ${jobs.length} total`
  )
  return filtered
}