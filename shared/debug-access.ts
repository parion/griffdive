import { KIT_STAGING_APP_SUFFIX } from './kit-access'

// The debug console rewrites a running crusade, so it exists on test
// deployments only. It needs an explicit opt-in (NUXT_PUBLIC_DEBUG_UI) and, on
// Fly, an app we know to be a test one: a flag set on production by mistake
// still leaves the console off. The server's answer is the one that counts;
// the browser's only decides whether to offer the controls.

const REVIEW_APP = /^pr-\d+-/
const PRODUCTION_HOST = /(^|\.)griffdive\.com$|^griffdive\.fly\.dev$/

export function debugAllowedOnServer(dev: boolean, flag: unknown, flyAppName: string | undefined): boolean {
  if (dev) {
    return true
  }
  const app = (flyAppName ?? '').toLowerCase()
  return Boolean(flag) && (!app || app.endsWith(KIT_STAGING_APP_SUFFIX) || REVIEW_APP.test(app))
}

export function debugAllowedOnHost(dev: boolean, flag: unknown, hostname: string | undefined): boolean {
  if (dev) {
    return true
  }
  return Boolean(flag) && !!hostname && !PRODUCTION_HOST.test(hostname.toLowerCase())
}
