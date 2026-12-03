import type { NewsPost, PublishedNewsPost } from "@/lib/db/schema"
import type { Locale } from "@/lib/i18n/utils"

export function getNewsLocaleState(draft: NewsPost, published: PublishedNewsPost | undefined, locale: Locale) {
  const zh = locale === "zh"
  const title = zh ? draft.title_zh : draft.title
  const content = zh ? draft.content_zh : draft.content
  const publishedAt = (zh ? published?.published_at_zh : published?.published_at_en) ?? null
  return {
    publishedAt,
    canPublish: !!(title?.trim() && content?.trim()),
    hasPendingChanges: !!publishedAt && (
      title !== (zh ? published?.title_zh : published?.title)
      || content !== (zh ? published?.content_zh : published?.content)
      || draft.cover_url !== (zh ? published?.cover_url_zh : published?.cover_url_en)
    ),
  }
}
