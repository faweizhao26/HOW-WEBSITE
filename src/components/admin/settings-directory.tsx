"use client"

import { ListTree } from "lucide-react"
import type { Locale } from "@/lib/i18n/utils"

const sections = [
  { label: { zh: "大会设置", en: "Conference settings" }, items: [
    ["conference", "大会信息", "Conference information"],
    ["registration", "报名方式", "Registration methods"],
    ["badges", "胸牌打印", "Badge printing"],
    ["cfp", "征稿设置", "Call for proposals"],
    ["hero", "首页主视觉", "Homepage hero"],
    ["footer", "页脚", "Footer"],
  ] },
  { label: { zh: "页面内容", en: "Page content" }, needsContent: true, items: [
    ["home", "首页栏目", "Homepage sections"],
    ["progress", "首页筹备进展", "Homepage updates"],
    ["about", "关于大会", "About"],
    ["past-conferences", "往届回顾", "Past conferences"],
    ["venue", "会场与联系方式", "Venue and contacts"],
    ["attend", "参会指南", "Attendee guide"],
    ["speaker-guide", "讲者指南", "Speaker guide"],
    ["media", "宣传资料中心", "Media resources"],
    ["sponsor-packages", "赞助方案与招商 PDF", "Sponsorship packages and prospectus"],
    ["sponsor-recruitment", "赞助招募", "Sponsor recruitment"],
    ["faq", "大会问答", "Conference FAQ"],
    ["privacy", "隐私条款", "Privacy policy"],
    ["conduct", "行为准则", "Code of conduct"],
  ] },
  { label: { zh: "发布", en: "Publication" }, needsHistory: true, items: [
    ["history", "发布历史", "Release history"],
  ] },
] as const

function jumpTo(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  for (let element: HTMLElement | null = target; element; element = element.parentElement) {
    if (element instanceof HTMLDetailsElement) element.open = true
  }
  const focus = target instanceof HTMLDetailsElement ? target.querySelector("summary") : target
  focus?.focus({ preventScroll: true })
  target.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })
}

export function SettingsDirectory({ locale, hasContent, hasHistory }: { locale: Locale; hasContent: boolean; hasHistory: boolean }) {
  const heading = locale === "zh" ? "设置目录" : "Settings directory"
  const visible = sections.filter(group => (!("needsContent" in group) || hasContent) && (!("needsHistory" in group) || hasHistory))
  return <nav aria-label={heading} className="sticky top-16 z-20 min-w-0 self-start border-b bg-background py-2 xl:top-20 xl:col-start-2 xl:row-start-3 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:overscroll-contain xl:border-b-0 xl:border-l xl:py-0 xl:pl-4 xl:pr-2">
    <label className="flex min-w-0 items-center gap-2 xl:hidden">
      <ListTree className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{heading}</span>
      <select value="" onChange={event => jumpTo(event.target.value)} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm">
        <option value="">{heading}</option>
        {visible.map(group => <optgroup key={group.label.en} label={group.label[locale]}>
          {group.items.map(([key, zh, en]) => <option key={key} value={`settings-section-${key}`}>{locale === "zh" ? zh : en}</option>)}
        </optgroup>)}
      </select>
    </label>
    <div className="hidden space-y-4 xl:block">
      <p className="flex items-center gap-2 text-sm font-semibold"><ListTree className="size-4 text-muted-foreground" aria-hidden="true" />{heading}</p>
      {visible.map(group => <section key={group.label.en} aria-label={group.label[locale]}>
        <p className="px-1.5 pb-1 text-xs font-semibold text-muted-foreground">{group.label[locale]}</p>
        <ul className="space-y-0.5">
          {group.items.map(([key, zh, en]) => {
            const id = `settings-section-${key}`
            return <li key={key}><a href={`#${id}`} onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              jumpTo(id)
            }} className="block break-words rounded-md px-1.5 py-1 text-sm leading-5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px]">{locale === "zh" ? zh : en}</a></li>
          })}
        </ul>
      </section>)}
    </div>
  </nav>
}
