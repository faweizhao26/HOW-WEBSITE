import { safeAuthRedirect } from "./redirect.ts"

export function googleCallbackURL(origin: string, next: string) {
  const url = new URL("/auth/callback", origin)
  url.searchParams.set("flow", "google")
  url.searchParams.set("next", safeAuthRedirect(next))
  return url.href
}

export async function isGoogleSignInEnabled(url: string | undefined, key: string | undefined, fetcher: typeof fetch = fetch) {
  if (!url || !key) return false
  try {
    const response = await fetcher(new URL("/auth/v1/settings", url), {
      headers: { apikey: key },
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    return response.ok && (await response.json())?.external?.google === true
  } catch {
    return false
  }
}
