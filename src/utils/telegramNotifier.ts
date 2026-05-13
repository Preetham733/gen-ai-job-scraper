import axios from 'axios'
import * as dotenv from 'dotenv'
import { Job } from '../types/job'

dotenv.config()

/*
  How to create a Telegram bot:
  1. Open Telegram, search for @BotFather
  2. Send /newbot and follow instructions
  3. Copy the token it gives you — paste in .env as TELEGRAM_BOT_TOKEN
  4. Start a chat with your bot, then visit:
     https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates
  5. Send any message to your bot, then check getUpdates again
  6. Copy the chat id number — paste in .env as TELEGRAM_CHAT_ID
*/

export async function sendTelegramSummary(
  jobs: Job[],
  totalScraped: number
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID

  if (!token || !chatId) {
    console.warn('[Telegram] Bot token or chat ID not set — skipping notification')
    return
  }

  const apiUrl = `https://api.telegram.org/bot${token}/sendMessage`

  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  const dateStr = new Date()
    .toISOString()
    .split('T')[0]
    .replace(/-/g, '_')

  const header = [
    '🔍 <b>TechifyNow Daily QA Jobs</b>',
    `📅 Date: ${today}`,
    `📊 Total Found: ${totalScraped} | After Filter: ${jobs.length}`,
    '',
    'Sending top 15 leads below...',
  ].join('\n')

  try {
    await axios.post(apiUrl, {
      chat_id: chatId,
      text: header,
      parse_mode: 'HTML',
    })

    const topJobs = jobs.slice(0, 15)

    for (let i = 0; i < topJobs.length; i += 5) {
      const batch = topJobs.slice(i, i + 5)

      const message = batch
        .map(
          (job) =>
            `🏢 ${job.company}\n` +
            `💼 ${job.title}\n` +
            `📍 ${job.location}\n` +
            `🗓 Posted: ${job.postedDate}\n` +
            `🔗 Apply: ${job.url}\n` +
            `─────────────────`
        )
        .join('\n\n')

      await axios.post(apiUrl, {
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      })

      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    await axios.post(apiUrl, {
      chat_id: chatId,
      text:
        `✅ Scrape complete. Check your Excel file for full list.\n` +
        `📁 File: jobs_${dateStr}.xlsx`,
      parse_mode: 'HTML',
    })

    console.log('[Telegram] All messages sent successfully')
  } catch (err: any) {
    console.error('[Telegram] Error sending message:', err?.message ?? err)
  }
}