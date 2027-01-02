import { feedbackKV } from '../../utils/feedback-storage'
import { bearerTokenMatches, feedbackFeed, readInbox } from '../../utils/feedback'
import { createRateLimiter } from '../../utils/rate-limit'
import { clientIpFromHeaders } from '../../utils/client-ip'

// A bot polls every few minutes at most; this mainly slows token guessing.
const feedLimiter = createRateLimiter(30, 10 * 60_000)

export default defineEventHandler(async (event) => {
  // Without the secret the feed does not exist: review apps and local dev stay closed.
  const token = process.env.FEEDBACK_TOKEN ?? ''
  if (!token) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  }

  const ip = clientIpFromHeaders(event.headers, event.node.req.socket?.remoteAddress) ?? 'unknown'
  if (!feedLimiter.take(ip)) {
    throw createError({ statusCode: 429, statusMessage: 'Too many requests.' })
  }
  if (!bearerTokenMatches(getRequestHeader(event, 'authorization'), token)) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  setResponseHeader(event, 'Cache-Control', 'no-store')
  const since = Number(getQuery(event).since) || 0
  return { notes: feedbackFeed(await readInbox(feedbackKV()), since) }
})
