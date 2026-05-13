import ExcelJS from 'exceljs'
import * as path from 'path'
import * as fs from 'fs'
import { Job } from '../types/job'

export async function saveJobsToExcel(jobs: Job[]): Promise<string> {
  const today = new Date()
  const dateStr = `${today.getFullYear()}_${String(today.getMonth() + 1).padStart(2, '0')}_${String(today.getDate()).padStart(2, '0')}`
  const fileName = `jobs_${dateStr}.xlsx`
  const filePath = path.join('results', fileName)

  // Always delete and recreate — every run gets a fresh file
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath)

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('QA Jobs')

  sheet.columns = [
    { header: 'Title',        key: 'title',       width: 40 },
    { header: 'Company',      key: 'company',     width: 25 },
    { header: 'City Group',   key: 'cityGroup',   width: 14 },
    { header: 'Location',     key: 'location',    width: 20 },
    { header: 'Exp Required', key: 'experience',  width: 15 },
    { header: 'Skills',       key: 'skills',      width: 35 },
    { header: 'Posted Date',  key: 'postedDate',  width: 15 },
    { header: 'Source',       key: 'source',      width: 12 },
    { header: 'URL',          key: 'url',         width: 60 },
    { header: 'Applied',      key: 'appliedFlag', width: 10 },
  ]

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } }
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
  headerRow.height = 25
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  const cityGroup = (loc: string): string => {
    const l = loc.toLowerCase()
    if (l.includes('bangalore') || l.includes('bengaluru')) return 'Bangalore'
    if (l.includes('hyderabad')) return 'Hyderabad'
    return 'Other'
  }

  let addedCount = 0

  for (const job of jobs) {
    const row = sheet.addRow([
      job.title,
      job.company,
      cityGroup(job.location),
      job.location,
      job.experience,
      job.skills,
      job.postedDate,
      job.source,
      job.url,
      job.appliedFlag ? 'Yes' : 'No',
    ])

    if (job.url) {
      row.getCell(9).value = { text: 'Apply', hyperlink: job.url }
      row.getCell(9).font = { color: { argb: 'FF2563EB' }, underline: true }
    }

    // Naukri = light amber, LinkedIn = light blue — makes source groups visually distinct
    row.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: job.source === 'Naukri' ? 'FFFFF8E7' : 'FFE8F0FE' },
    }

    row.alignment = { vertical: 'top', wrapText: true }
    addedCount++
  }

  await workbook.xlsx.writeFile(filePath)
  console.log(`Saved ${addedCount} jobs to ${fileName}`)
  return fileName
}