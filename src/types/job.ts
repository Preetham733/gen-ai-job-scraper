// A TypeScript interface is a contract that defines the shape of an object.
// In automation projects, interfaces ensure every scraped job has the same fields.
// If a field is missing or wrong type, TypeScript will show an error before you even run the code.

// Why define types for scraped data?
// Websites change their HTML — if a field disappears, TypeScript catches it immediately.
// It also gives you autocomplete in VS Code when you type job. anywhere in the project.

// What happens if you add a field not in the interface?
// TypeScript will show a red underline error: "Object literal may only specify known properties"

export interface Job {
  title: string        // Job title text
  company: string      // Company name
  location: string     // City or Remote
  url: string          // Link to the job posting
  experience: string   // Years of experience required
  skills: string       // Skills mentioned in the listing
  postedDate: string   // When it was posted e.g. "1 day ago"
  source: string       // Where we scraped it from e.g. "Naukri" or "LinkedIn"
  appliedFlag: boolean // Have you applied? Default false
}

// ScraperResult wraps the output of each scraper
// so we always know where jobs came from and if any errors happened

export interface ScraperResult {
  source: string      // Which website was scraped e.g. "Naukri"
  jobs: Job[]         // Array of all jobs found
  scrapedAt: string   // Timestamp of when scrape ran
  totalFound: number  // How many jobs were found
  errors: string[]    // Any error messages caught during scraping
}