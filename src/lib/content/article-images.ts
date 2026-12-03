const id = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}"
const publicImagePath = new RegExp(`^/storage/v1/object/public/conference-media/site-content/${id}/${id}\\.(?:png|jpg|webp|gif)$`, "i")

export function isSiteImageUrl(value: string, projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") {
  try {
    const url = new URL(value)
    const project = new URL(projectUrl)
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === project.origin
      && !url.username && !url.password && !url.search && !url.hash && publicImagePath.test(url.pathname)
  } catch { return false }
}

export function insertArticleImage(body: string, caret: number, url: string, filename: string) {
  const alt = filename.replace(/\.[^.]+$/, "").replace(/[\r\n]+/g, " ").trim().replace(/[\\\[\]]/g, "\\$&")
  const before = body.slice(0, caret)
  const after = body.slice(caret)
  const leftBreak = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n"
  const rightBreak = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n"
  const inserted = `${before}${leftBreak}![${alt}](<${url}>)${rightBreak}`
  return { body: inserted + after, caret: inserted.length + (after.startsWith("\n\n") ? 2 : after.startsWith("\n") ? 1 : 0) }
}
