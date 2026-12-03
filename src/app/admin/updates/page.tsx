"use client"

import { useLocale } from "@/lib/i18n/provider"

import Image from "next/image"
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from "react"
import { Calendar, FileUp, Newspaper, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { unpublishNewsPost } from "@/app/admin/actions/publication"
import { PublicationActions } from "@/components/admin/publication-actions"
import { PublicationBadge } from "@/components/admin/publication-badge"
import { MediaUploadContext, SiteMediaField, SiteMediaUploadButton } from "@/components/admin/site-media-field"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import type { NewsPost, PublishedNewsPost } from "@/lib/db/schema"
import { getNewsLocaleState } from "@/lib/content/publication-state"
import { insertArticleImage, isSiteImageUrl } from "@/lib/content/article-images"
import { readNewsMarkdown } from "@/lib/admin/news-markdown-import"
import { admin as adminT, common } from "@/lib/i18n/translations"
import { addNews as addToStore, getNews, getPublishedMockNews, removeNews as removeFromStore, updateNews as updateInStore } from "@/lib/mock-data"
import { createClient } from "@/lib/supabase/client"
import { isMockMode } from "@/lib/utils"


async function fetchNewsRows() {
  const supabase = createClient()
  const [drafts, published] = await Promise.all([
    supabase.from("news_posts").select("*").order("updated_at", { ascending: false }),
    supabase.from("published_news_posts").select("*"),
  ])
  if (drafts.error) throw drafts.error
  if (published.error) throw published.error
  return { drafts: (drafts.data ?? []) as NewsPost[], published: (published.data ?? []) as PublishedNewsPost[] }
}

function PostForm({ post, locale, onSaved }: { post?: NewsPost; locale: "en" | "zh"; onSaved: () => void }) {
  const [title, setTitle] = useState(post?.title || "")
  const [titleZh, setTitleZh] = useState(post?.title_zh || "")
  const [content, setContent] = useState(post?.content || "")
  const [contentZh, setContentZh] = useState(post?.content_zh || "")
  const [coverUrl, setCoverUrl] = useState(post?.cover_url || "")
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [uploads, setUploads] = useState(0)
  const importVersion = useRef(0)
  const imageCaret = useRef<{ id: string; index: number } | null>(null)
  const mockMode = isMockMode()
  const zh = locale === "zh"
  const busy = saving || importing || uploads > 0
  const reportUpload = useCallback((active: boolean) => setUploads(count => Math.max(0, count + (active ? 1 : -1))), [])

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen && uploads > 0) return
    importVersion.current++
    setImporting(false)
    imageCaret.current = null
    if (nextOpen) {
      setTitle(post?.title ?? "")
      setTitleZh(post?.title_zh ?? "")
      setContent(post?.content ?? "")
      setContentZh(post?.content_zh ?? "")
      setCoverUrl(post?.cover_url ?? "")
    }
    setOpen(nextOpen)
  }

  async function importMarkdown(event: ChangeEvent<HTMLInputElement>, language: "en" | "zh") {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (!file || busy) return

    const version = ++importVersion.current
    const chinese = language === "zh"
    const currentBody = chinese ? contentZh : content
    const setImportedTitle = chinese ? setTitleZh : setTitle
    const setImportedBody = chinese ? setContentZh : setContent
    setImporting(true)
    try {
      const article = await readNewsMarkdown(file, chinese ? titleZh : title)
      if (version !== importVersion.current) return
      if (currentBody.trim() && currentBody !== article.body && !window.confirm(zh ? "用导入的文件替换此语言的正文？" : "Replace the body in this language with the imported file?")) return
      if (article.title) setImportedTitle(article.title)
      setImportedBody(article.body)
      toast.success(zh ? "Markdown 已导入草稿" : "Markdown imported into the draft")
    } catch (error) {
      if (version !== importVersion.current) return
      const code = error instanceof Error ? error.message : ""
      const messages = {
        file_type: zh ? "请选择 .md 或 .markdown 文件。" : "Choose a .md or .markdown file.",
        file_size: zh ? "Markdown 文件不能超过 512 KB。" : "The Markdown file must be 512 KB or smaller.",
        encoding: zh ? "无法读取文件，请使用 UTF-8 编码。" : "Could not read the file. Use UTF-8 encoding.",
        empty: zh ? "这个文件没有正文可导入。" : "There is no article body to import.",
      }
      toast.error(messages[code as keyof typeof messages] || (zh ? "文件导入失败。" : "Unable to import the file."))
    } finally {
      if (version === importVersion.current) setImporting(false)
    }
  }

  function rememberCaret(id: string) {
    const textarea = document.getElementById(id)
    imageCaret.current = textarea instanceof HTMLTextAreaElement ? { id, index: textarea.selectionEnd } : null
  }

  function insertImage(id: string, body: string, updateBody: (value: string) => void, url: string, file: File) {
    const caret = imageCaret.current?.id === id ? imageCaret.current.index : body.length
    const inserted = insertArticleImage(body, caret, url, file.name)
    imageCaret.current = null
    updateBody(inserted.body)
    requestAnimationFrame(() => {
      const textarea = document.getElementById(id)
      if (textarea instanceof HTMLTextAreaElement) {
        textarea.focus()
        textarea.setSelectionRange(inserted.caret, inserted.caret)
      }
    })
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const payload = {
      title: title.trim(),
      title_zh: titleZh.trim() || null,
      content: content.trim(),
      content_zh: contentZh.trim() || null,
      cover_url: coverUrl.trim() || null,
    }
    if ((!payload.title || !payload.content) && (!payload.title_zh || !payload.content_zh)) {
      toast.error(zh ? "请至少完整填写一种语言的标题和正文。" : "Complete the title and body in at least one language.")
      return
    }

    setSaving(true)
    const now = new Date().toISOString()
    try {
      if (mockMode) {
        if (post) {
          updateInStore(post.id, { ...payload, updated_at: now })
        } else {
          addToStore({
            ...payload,
            id: `mn-${Date.now()}`,
            publication_status: "draft",
            published_at: null,
            published_by: null,
            created_at: now,
            updated_at: now,
          })
        }
      } else {
        const supabase = createClient()
        const query = post
          ? supabase.from("news_posts").update(payload).eq("id", post.id)
          : supabase.from("news_posts").insert(payload)
        const { error } = await query
        if (error) throw error
      }

      toast.success(post ? adminT.postUpdated[locale] : adminT.postPublished[locale])
      setOpen(false)
      onSaved()
    } catch {
      toast.error(locale === "zh" ? "动态草稿保存失败" : "Unable to save news draft")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={post ? <Button variant="outline" size="sm" /> : <Button />}>
        {post ? <><Pencil />{locale === "zh" ? "编辑" : "Edit"}</> : <><Plus />{adminT.newPost[locale]}</>}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{post ? adminT.editPost[locale] : adminT.newPost[locale]}</DialogTitle></DialogHeader>
        <MediaUploadContext.Provider value={reportUpload}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor={`post-title-${post?.id ?? "new"}`}>{common.title[locale]} (EN)</Label><Input id={`post-title-${post?.id ?? "new"}`} value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy} /></div>
            <div className="space-y-2"><Label htmlFor={`post-title-zh-${post?.id ?? "new"}`}>{common.title[locale]} (中文)</Label><Input id={`post-title-zh-${post?.id ?? "new"}`} value={titleZh} onChange={(event) => setTitleZh(event.target.value)} disabled={busy} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              { language: "en", id: `post-content-${post?.id ?? "new"}`, label: "EN", value: content, onChange: setContent },
              { language: "zh", id: `post-content-zh-${post?.id ?? "new"}`, label: "中文", value: contentZh, onChange: setContentZh },
            ] as const).map(field => <div className="min-w-0 space-y-2" key={field.language}>
              <Label htmlFor={field.id}>{common.content[locale]} ({field.label})</Label>
              <div className="flex flex-wrap items-center gap-2">
                <input id={`${field.id}-file`} type="file" accept=".md,.markdown,text/markdown" hidden
                  onChange={event => void importMarkdown(event, field.language)} />
                <Button type="button" variant="outline" size="sm" disabled={busy}
                  aria-label={zh ? `导入 Markdown（${field.label}）` : `Import Markdown (${field.label})`}
                  onClick={() => { const input = document.getElementById(`${field.id}-file`); if (input instanceof HTMLInputElement) input.click() }}>
                  <FileUp aria-hidden="true" />{zh ? "导入 Markdown" : "Import Markdown"}
                </Button>
                <SiteMediaUploadButton kind="image" size="sm" locale={locale} disabled={busy}
                  label={zh ? "上传并插入图片" : "Insert image"}
                  ariaLabel={zh ? `上传并插入图片（${field.label}）` : `Insert image (${field.label})`}
                  onBeforePick={() => rememberCaret(field.id)}
                  onUploaded={(url, file) => insertImage(field.id, field.value, field.onChange, url, file)} />
              </div>
              <Textarea id={field.id} value={field.value} onChange={event => field.onChange(event.target.value)} rows={7} disabled={busy} />
            </div>)}
          </div>
          <SiteMediaField path="news.cover_url" label={zh ? "封面图片（可选）" : "Cover image (optional)"} kind="image" type="url"
            locale={locale} value={coverUrl} onChange={setCoverUrl} disabled={busy} />
          {isSiteImageUrl(coverUrl) && <Image src={coverUrl} alt={zh ? "封面预览" : "Cover preview"} unoptimized
            width={192} height={108} className="aspect-video h-auto w-48 max-w-full rounded-md object-cover" />}
          <Button type="submit" disabled={busy} className="w-full">{saving ? adminT.saving[locale] : (locale === "zh" ? "保存草稿" : "Save draft")}</Button>
        </form>
        </MediaUploadContext.Provider>
      </DialogContent>
    </Dialog>
  )
}

export default function AdminUpdatesPage() {
  const locale = useLocale()
  const mockMode = isMockMode()
  const [posts, setPosts] = useState<NewsPost[]>(() => mockMode ? getNews() : [])
  const [publishedPosts, setPublishedPosts] = useState<PublishedNewsPost[]>(() => mockMode ? getPublishedMockNews() : [])
  const [loading, setLoading] = useState(!mockMode)

  const loadPosts = useCallback(async () => {
    if (mockMode) {
      setPosts(getNews())
      setLoading(false)
      return
    }
    try {
      const rows = await fetchNewsRows()
      setPosts(rows.drafts)
      setPublishedPosts(rows.published)
    } catch {
      toast.error(locale === "zh" ? "动态数据加载失败" : "Unable to load news drafts")
    } finally {
      setLoading(false)
    }
  }, [locale, mockMode])

  useEffect(() => {
    if (mockMode) return
    let cancelled = false
    fetchNewsRows()
      .then((rows) => {
        if (!cancelled) {
          setPosts(rows.drafts)
          setPublishedPosts(rows.published)
        }
      })
      .catch(() => {
        if (!cancelled) toast.error(locale === "zh" ? "动态数据加载失败" : "Unable to load news drafts")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [locale, mockMode])

  async function deletePost(post: NewsPost) {
    try {
      if (mockMode) {
        removeFromStore(post.id)
      } else {
        if (post.publication_status === "published") {
          const result = await unpublishNewsPost(post.id)
          if (!result.ok) throw new Error(result.message)
        }
        const { error } = await createClient().from("news_posts").delete().eq("id", post.id)
        if (error) throw error
      }
      toast.success(adminT.postDeleted[locale])
      loadPosts()
    } catch {
      toast.error(locale === "zh" ? "删除失败" : "Unable to delete news draft")
    }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-10 w-52" />{[1, 2, 3].map((item) => <Skeleton key={item} className="h-28" />)}</div>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{adminT.updates[locale]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{locale === "zh" ? "发布日期由发布操作生成；编辑草稿不会立即修改官网。" : "Publication time is set when you publish; draft edits do not immediately change the site."}</p>
        </div>
        <PostForm locale={locale} onSaved={loadPosts} />
      </div>

      {posts.length === 0 ? (
        <div className="border-y py-20 text-center text-muted-foreground"><Newspaper className="mx-auto mb-4 size-10 opacity-50" /><p>{adminT.noUpdates[locale]}</p></div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const published = publishedPosts.find(row => row.id === post.id)
            return (
              <Card key={post.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-48">
                      <h2 className="break-words font-medium">{locale === "zh" ? post.title_zh || post.title : post.title || post.title_zh}</h2>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{locale === "zh" ? post.content_zh || post.content : post.content || post.content_zh}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <PostForm post={post} locale={locale} onSaved={loadPosts} />
                      <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-red-500" onClick={() => deletePost(post)} aria-label={locale === "zh" ? "删除整篇动态" : "Delete entire news post"}><Trash2 /></Button>
                    </div>
                  </div>
                  <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                    {(["zh", "en"] as const).map(newsLocale => {
                      const state = getNewsLocaleState(post, published, newsLocale)
                      const status = state.publishedAt ? "published" : "draft"
                      return <div key={newsLocale} className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-medium">{newsLocale === "zh" ? "中文" : "English"}</h3>
                          <PublicationBadge status={status} publishedAt={state.publishedAt} updatedAt={post.updated_at} locale={locale} hasPendingChanges={state.hasPendingChanges} />
                          {state.publishedAt && <time dateTime={state.publishedAt} className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Calendar className="size-3.5" aria-hidden="true" />{new Date(state.publishedAt).toLocaleDateString(locale === "zh" ? "zh-CN" : "en-US", { timeZone: "Asia/Shanghai", dateStyle: "medium" })}</time>}
                        </div>
                        {!mockMode && <PublicationActions id={post.id} kind="news" newsLocale={newsLocale} locale={locale} status={status} hasPendingChanges={state.hasPendingChanges} publishDisabled={!state.canPublish} onCompleted={loadPosts} />}
                        {!state.canPublish && <p className="text-xs text-muted-foreground">{locale === "zh" ? "标题或正文未填写" : "Title or body missing"}</p>}
                      </div>
                    })}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
