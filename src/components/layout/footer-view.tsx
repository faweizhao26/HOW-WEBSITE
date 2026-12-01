import Link from "next/link"
import type { SiteContent } from "@/lib/content/site-content"
import { OutreachLinks } from "@/components/content/outreach-views"
import type { Locale } from "@/lib/i18n/utils"
import { navigation } from "@/lib/i18n/translations"
import { getRegistrationOptions } from "@/lib/registration/settings"
import { footerCopyText } from "@/lib/content/footer-copy"

export function FooterView({ settings, content, locale }: {
  settings: Record<string, string> | null; content: SiteContent | null; locale: Locale
}) {
  const registrationHref = getRegistrationOptions(settings).href
  const copy = (key: Parameters<typeof footerCopyText>[1]) => footerCopyText(settings, key, locale)
  return (
    <footer className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 [overflow-wrap:anywhere]">
          <div>
            <h3 className="mb-4 inline-block bg-gradient-to-r from-emerald-600 to-cyan-600 bg-clip-text font-semibold text-transparent dark:from-emerald-400 dark:to-cyan-400">
              {copy("footer_title")}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {copy("footer_subtitle")}
            </p>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-300">{copy("footer_navigate")}</h4>
            <div className="space-y-2">
              <Link href="/about" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.about[locale]}</Link>
              <Link href="/speakers" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.speakers[locale]}</Link>
              <Link href="/schedule" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.schedule[locale]}</Link>
              <Link href="/attend" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.attend[locale]}</Link>
              <Link href="/sponsors" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.sponsors[locale]}</Link>
              <Link href="/venue" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.venue[locale]}</Link>
            </div>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-300">{copy("footer_participate")}</h4>
            <div className="space-y-2">
              {registrationHref && <Link href={registrationHref} referrerPolicy="no-referrer" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.register[locale]}</Link>}
              <Link href="/cfp" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.cfp[locale]}</Link>
              {content && <OutreachLinks content={content} locale={locale} />}
              <Link href="/code-of-conduct" className="block text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{navigation.codeOfConduct[locale]}</Link>
            </div>
          </div>
          <div>
            <h4 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-300">{copy("footer_contact")}</h4>
            <div className="space-y-2">
              {settings ? <><a href={`mailto:${settings.contact_email}`} className="block break-all text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200">{settings.contact_email}</a><p className="break-words text-sm text-zinc-600 dark:text-zinc-400">{locale === "zh" ? settings.conference_location_zh : settings.conference_location}</p></> : <p className="text-sm text-muted-foreground">{locale === "zh" ? "联系信息暂时无法加载" : "Contact information is temporarily unavailable"}</p>}
            </div>
          </div>
        </div>
        <div className="mt-10 border-t border-zinc-200 pt-6 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          <div className="flex flex-wrap items-center justify-center gap-4">
            <span>&copy; {new Date().getFullYear()} HOW 2027. All rights reserved.</span>
            <Link href="/privacy" className="hover:text-zinc-400 transition-colors">
              {locale === "zh" ? "隐私条款" : "Privacy Policy"}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
