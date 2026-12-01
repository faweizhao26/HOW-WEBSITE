import type { Bilingual } from "./site-content.ts"

export const footerCopyFields = [
  { key: "footer_title", label: { en: "Footer title", zh: "页脚主标题" }, fallback: { en: "HOW 2027", zh: "HOW 2027" } },
  { key: "footer_subtitle", label: { en: "Footer subtitle", zh: "页脚副标题" }, fallback: { en: "PostgreSQL Eco Conference", zh: "PostgreSQL 生态大会" } },
  { key: "footer_navigate", label: { en: "Navigation heading", zh: "导航栏目标题" }, fallback: { en: "Navigate", zh: "导航" } },
  { key: "footer_participate", label: { en: "Participation heading", zh: "参与栏目标题" }, fallback: { en: "Participate", zh: "参与" } },
  { key: "footer_contact", label: { en: "Contact heading", zh: "联系栏目标题" }, fallback: { en: "Contact", zh: "联系" } },
] as const satisfies readonly { key: string; label: Bilingual; fallback: Bilingual }[]

type FooterCopyKey = typeof footerCopyFields[number]["key"]
type CopyLanguage = keyof Bilingual
export const footerCopyMaxLength = 80

export function footerCopyKey(key: FooterCopyKey, locale: CopyLanguage) {
  return locale === "zh" ? `${key}_zh` : key
}

export function footerCopyText(settings: Record<string, string> | null, key: FooterCopyKey, locale: CopyLanguage) {
  const text = settings?.[footerCopyKey(key, locale)]?.trim()
  if (text && text.length <= footerCopyMaxLength) return text
  if (key === "footer_title" && settings?.conference_name?.trim()) return settings.conference_name.trim()
  return footerCopyFields.find(field => field.key === key)!.fallback[locale]
}
