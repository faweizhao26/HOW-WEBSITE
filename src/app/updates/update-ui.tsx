import Link from "next/link"
import { ArrowLeft, Calendar } from "lucide-react"
import type { Locale } from "@/lib/i18n/utils"

export function updateHref(id: string) {
  return `/updates/${encodeURIComponent(id)}`
}

export function UpdateDate({ date, locale }: { date: string; locale: Locale }) {
  return <time dateTime={date} className="inline-flex items-center gap-2 text-sm text-muted-foreground">
    <Calendar className="size-4 shrink-0" aria-hidden="true" />
    {new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", { dateStyle: "long", timeZone: "Asia/Shanghai" }).format(new Date(date))}
  </time>
}

export function UpdatesBackLink({ locale }: { locale: Locale }) {
  return <Link href="/updates" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400">
    <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />{locale === "zh" ? "返回会议动态" : "Back to conference updates"}
  </Link>
}
