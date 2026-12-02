import { Mail } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import type { CFPPolicy } from "@/lib/cfp/settings"
import { getCFPState } from "@/lib/cfp/settings"
import { ContentMarkdown } from "./content-markdown"

export function CFPPolicySummary({ policy, locale }: { policy: CFPPolicy; locale: "en" | "zh" }) {
  const state = getCFPState(policy)
  const intro = policy.intro[locale] || policy.intro.en
  const requirements = policy.requirements[locale] || policy.requirements.en
  const reviewNotes = policy.reviewNotes[locale] || policy.reviewNotes.en
  return <section className="mb-8 space-y-5 border-y py-5">
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Badge variant="outline">{state === "open" ? (locale === "zh" ? "征稿开放中" : "CFP open") : state === "expired" ? (locale === "zh" ? "征稿已截止" : "CFP deadline passed") : (locale === "zh" ? "征稿已关闭" : "CFP closed")}</Badge>
      <span className="text-muted-foreground">{policy.deadline ? `${locale === "zh" ? "截止" : "Deadline"}: ${policy.deadline} 23:59 (UTC+8)` : (locale === "zh" ? "截止日期待公布" : "Deadline to be announced")}</span>
    </div>
    {intro && <ContentMarkdown text={intro} />}
    {requirements && <div className="space-y-3 border-t pt-5">
      <h2 className="text-lg font-semibold">{locale === "zh" ? "提交要求" : "Submission requirements"}</h2>
      <ContentMarkdown text={requirements} nested />
    </div>}
    {reviewNotes && <div className="space-y-3 border-t pt-5">
      <h2 className="text-lg font-semibold">{locale === "zh" ? "审核及结果通知" : "Review and result notification"}</h2>
      <ContentMarkdown text={reviewNotes} nested />
    </div>}
    {policy.contactEmail && <p className="flex items-start gap-2 text-sm leading-6">
      <Mail aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <span className="font-medium">{locale === "zh" ? "投稿咨询：" : "Proposal inquiries: "}</span>
        <a href={`mailto:${policy.contactEmail}`} className="[overflow-wrap:anywhere] text-emerald-700 underline underline-offset-4 dark:text-emerald-400">{policy.contactEmail}</a>
      </span>
    </p>}
  </section>
}
