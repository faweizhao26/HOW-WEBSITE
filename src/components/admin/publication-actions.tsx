"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { EyeOff, RefreshCw, RotateCcw, Send } from "lucide-react"
import { toast } from "sonner"
import {
  setNewsLocalePublication,
  publishSession,
  publishSpeaker,
  publishSponsor,
  rollbackAgenda,
  rollbackSiteSettings,
  unpublishSession,
  unpublishSpeaker,
  unpublishSponsor,
  type PublicationActionResult,
} from "@/app/admin/actions/publication"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n/utils"

type ItemKind = "speaker" | "session" | "sponsor"
type ReleaseKind = "agenda-release" | "settings-release"

type PublicationActionsProps = {
  id: string
  locale: Locale
  status?: "draft" | "published"
  hasPendingChanges?: boolean
  publishDisabled?: boolean
  onCompleted?: () => void
} & ({ kind: "news"; newsLocale: Locale } | { kind: ItemKind | ReleaseKind; newsLocale?: never })

const publishActions = {
  speaker: publishSpeaker,
  session: publishSession,
  sponsor: publishSponsor,
} as const

const unpublishActions = {
  speaker: unpublishSpeaker,
  session: unpublishSession,
  sponsor: unpublishSponsor,
} as const

export function PublicationActions({
  id,
  locale,
  kind,
  newsLocale,
  status = "draft",
  hasPendingChanges = false,
  publishDisabled = false,
  onCompleted,
}: PublicationActionsProps) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const isRelease = kind === "agenda-release" || kind === "settings-release"
  const language = newsLocale ? (locale === "zh" ? (newsLocale === "zh" ? "中文" : "英文") : (newsLocale === "zh" ? "Chinese" : "English")) : null
  const publishLabel = status === "draft" ? (locale === "zh" ? "发布" : "Publish")
    : locale === "zh" ? (hasPendingChanges ? "更新" : "重新发布") : (hasPendingChanges ? "Update" : "Republish")
  const unpublishLabel = locale === "zh" ? "撤销发布" : "Unpublish"
  const languageSuffix = language ? `${locale === "en" ? " " : ""}${language}` : ""

  function complete(result: PublicationActionResult, successMessage: string) {
    if (result.ok) {
      toast.success(successMessage)
      onCompleted?.()
      router.refresh()
      return
    }
    toast.error(result.message)
  }

  function publish() {
    if (isRelease) return
    startTransition(async () => {
      const result = kind === "news" ? await setNewsLocalePublication(id, newsLocale, true) : await publishActions[kind](id)
      complete(result, locale === "zh" ? "发布成功" : "Published")
    })
  }

  function runDestructive() {
    startTransition(async () => {
      const result = kind === "agenda-release"
        ? await rollbackAgenda(id)
        : kind === "settings-release"
          ? await rollbackSiteSettings(id)
          : kind === "news"
            ? await setNewsLocalePublication(id, newsLocale, false)
            : await unpublishActions[kind](id)
      complete(
        result,
        isRelease
          ? (locale === "zh" ? "已回滚到所选版本" : "Release restored")
          : (locale === "zh" ? "已撤销发布" : "Unpublished")
      )
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!isRelease && (
        <Button size="sm" onClick={publish} disabled={isPending || publishDisabled}>
          {status === "published" ? <RefreshCw /> : <Send />}
          {kind !== "news" && status === "published" && hasPendingChanges
            ? (locale === "zh" ? "发布更改" : "Publish changes")
            : publishLabel + languageSuffix}
        </Button>
      )}

      {(status === "published" || isRelease) && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button size="sm" variant="outline" disabled={isPending} />}>
            {isRelease ? <RotateCcw /> : <EyeOff />}
            {isRelease ? (locale === "zh" ? "回滚" : "Restore") : unpublishLabel + languageSuffix}
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{locale === "zh" ? "确认此操作？" : "Confirm this action?"}</AlertDialogTitle>
              <AlertDialogDescription>
                {isRelease
                  ? (locale === "zh" ? "公开内容将恢复为这个历史版本。" : "Public content will be restored to this release.")
                  : language
                    ? (locale === "zh" ? `只下架${language}版本，草稿和另一语言版本不受影响。` : `Only the ${language} version is removed. The draft and the other language are kept.`)
                    : (locale === "zh" ? "此内容将从公开网站移除，草稿会保留。" : "This content will be removed from the public site while its draft is kept.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{locale === "zh" ? "取消" : "Cancel"}</AlertDialogCancel>
              <AlertDialogAction onClick={runDestructive} disabled={isPending}>
                {locale === "zh" ? "确认" : "Confirm"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
