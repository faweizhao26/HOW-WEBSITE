import { cookies } from "next/headers"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { pageMetadata } from "@/lib/seo/page-metadata"
import { getPublishedNews } from "@/lib/content/public"
import { getLocale } from "@/lib/i18n/utils"
import { UpdateDate, updateHref } from "./update-ui"

export function generateMetadata() { return pageMetadata("/updates") }

export default async function UpdatesPage() {
  const cookieStore = await cookies()
  const locale = getLocale(cookieStore.get("lang")?.value)
  const result = await getPublishedNews(locale)
  const posts = result.status === "ready" ? result.data : []

  return (
    <div data-content-state={result.status} className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-4xl font-bold text-zinc-950 dark:text-white">
        {locale === "zh" ? "会议动态" : "Conference Updates"}
      </h1>

      {result.status === "error" && (
        <div className="border-y border-zinc-200 py-10 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {locale === "zh" ? "会议动态暂时无法加载，请稍后再试。" : "Conference updates are temporarily unavailable. Please try again later."}
        </div>
      )}

      {result.status === "empty" && (
        <div className="border-y border-zinc-200 py-10 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          {locale === "zh"
            ? "会议筹备动态会在这里更新。当前还没有正式发布的公告。"
            : "Planning updates will appear here once they are ready. No official announcements have been published yet."}
        </div>
      )}

      {result.status === "ready" && (
        <ul className="divide-y border-y">
          {posts.map((post) => (
            <li key={post.id}>
              <Link href={updateHref(post.id)} className="group flex min-h-24 items-center gap-3 px-2 py-5 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:gap-5 sm:px-4">
                {post.cover_url && (
                  <div className="relative aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-md bg-muted sm:w-28">
                    <Image src={post.cover_url} alt="" fill unoptimized sizes="(min-width: 640px) 112px, 64px" className="object-cover" />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <UpdateDate date={post.published_at} locale={locale} />
                  <h2 className="font-semibold leading-snug text-foreground [overflow-wrap:anywhere] group-hover:text-emerald-700 sm:text-lg dark:group-hover:text-emerald-400">
                    {post.title}
                  </h2>
                </div>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
