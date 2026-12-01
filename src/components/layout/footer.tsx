import { FooterView } from "@/components/layout/footer-view"
import { getPublishedSettings } from "@/lib/content/public"
import { defaultSiteSettings } from "@/lib/content/settings"
import { parseSiteContent } from "@/lib/content/site-content"
import type { Locale } from "@/lib/i18n/utils"

export async function Footer({ locale }: { locale: Locale }) {
  const result = await getPublishedSettings()
  const settings = result.status === "error" ? null : result.status === "empty" ? defaultSiteSettings : result.data
  let content = null
  try { if (settings) content = parseSiteContent(settings) } catch { /* Keep existing navigation available. */ }
  return <FooterView settings={settings} content={content} locale={locale} />
}
