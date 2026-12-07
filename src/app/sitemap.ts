import type { MetadataRoute } from "next"
import { PUBLIC_CONTENT_CACHE_TAG, PUBLIC_CONTENT_REVALIDATE_SECONDS } from "../lib/content/cache-policy.ts"
import { outreachPageVisible, parseSiteContent } from "../lib/content/site-content.ts"
import {
  buildSitemapEntries,
  indexingEnabled,
  siteOrigin,
  type OptionalPublicPagePath,
  type SitemapNewsItem,
} from "../lib/seo/metadata.ts"

export const dynamic = "force-dynamic"

const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

async function fetchPublicJson<T>(url: string, key: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
      cache: "force-cache",
      next: { revalidate: PUBLIC_CONTENT_REVALIDATE_SECONDS, tags: [PUBLIC_CONTENT_CACHE_TAG] },
    } as RequestInit)
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!indexingEnabled()) return []

  const origin = siteOrigin()
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes("placeholder") || supabaseKey.includes("placeholder")) {
    return buildSitemapEntries({ origin })
  }

  let restOrigin: string
  try {
    restOrigin = new URL(supabaseUrl).origin
  } catch {
    return buildSitemapEntries({ origin })
  }

  const [newsRows, settingsRows] = await Promise.all([
    fetchPublicJson<SitemapNewsItem[]>(
      `${restOrigin}/rest/v1/published_news_posts?select=id,published_at_zh,published_at_en&or=(published_at_zh.not.is.null,published_at_en.not.is.null)&order=id.asc`,
      supabaseKey,
    ),
    fetchPublicJson<{ payload?: Record<string, string> }[]>(
      `${restOrigin}/rest/v1/site_settings_releases?select=payload&is_current=eq.true&limit=1`,
      supabaseKey,
    ),
  ])

  const extraPaths: OptionalPublicPagePath[] = []
  try {
    const payload = settingsRows?.[0]?.payload
    if (payload) {
      const content = parseSiteContent(payload)
      if (outreachPageVisible(content.outreach.speakerGuide)) extraPaths.push("/speaker-guide")
      if (outreachPageVisible(content.outreach.media)) extraPaths.push("/media")
    }
  } catch {
    // Keep static sitemap routes available even if settings payload cannot be parsed.
  }

  const newsItems = Array.isArray(newsRows)
    ? newsRows.filter(row => typeof row?.id === "string" && UUID_RE.test(row.id))
    : []

  return buildSitemapEntries({ origin, extraPaths, newsItems })
}
