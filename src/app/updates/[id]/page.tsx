import type { Metadata } from "next"
import { cookies } from "next/headers"
import Image from "next/image"
import { notFound } from "next/navigation"
import { cache } from "react"
import { ContentMarkdown } from "@/components/content/content-markdown"
import { getPublishedNewsPost } from "@/lib/content/public"
import { getLocale } from "@/lib/i18n/utils"
import { buildPageMetadata, indexingEnabled, siteOrigin } from "@/lib/seo/metadata"
import { UpdateDate, UpdatesBackLink, updateHref } from "../update-ui"

type Props = { params: Promise<{ id: string }> }
const loadPost = cache(getPublishedNewsPost)

async function loadArticle(params: Props["params"]) {
  const [{ id }, cookieStore] = await Promise.all([params, cookies()])
  const locale = getLocale(cookieStore.get("lang")?.value)
  return { result: await loadPost(id, locale), locale }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { result, locale } = await loadArticle(params)
  if (result.status !== "ready") return { robots: { index: false, follow: false } }

  const post = result.data
  const title = `${post.title} | HOW 2027`
  const canonical = `${siteOrigin()}${updateHref(post.id)}`
  const base = buildPageMetadata("/updates", locale, { indexable: indexingEnabled() })
  return {
    ...base, title, alternates: { canonical },
    openGraph: { ...base.openGraph, type: "article", title, url: canonical, publishedTime: post.published_at },
    twitter: { ...base.twitter, card: "summary_large_image", title },
  }
}

export default async function UpdateArticle({ params }: Props) {
  const { result, locale } = await loadArticle(params)
  if (result.status === "empty") notFound()

  if (result.status === "error") return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-12 sm:px-6">
      <UpdatesBackLink locale={locale} />
      <p role="alert">{locale === "zh" ? "这篇动态暂时无法加载，请稍后再试。" : "This update is temporarily unavailable. Please try again later."}</p>
    </div>
  )

  const post = result.data
  return (
    <article className="mx-auto max-w-3xl space-y-7 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <UpdatesBackLink locale={locale} />
      <header className="space-y-3 border-b pb-6">
        <UpdateDate date={post.published_at} locale={locale} />
        <h1 className="text-3xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-4xl">
          {post.title}
        </h1>
      </header>
      {post.cover_url && <Image src={post.cover_url} alt="" width={1200} height={675} unoptimized className="h-auto w-full rounded-md" />}
      <ContentMarkdown text={post.content} articleImages className="leading-7 text-foreground/85" />
    </article>
  )
}
