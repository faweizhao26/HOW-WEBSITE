const maxMarkdownBytes = 512 * 1024

export async function readNewsMarkdown(file: Pick<File, "name" | "size" | "arrayBuffer">, currentTitle: string): Promise<{ title?: string; body: string }> {
  if (!/\.m(?:d|arkdown)$/i.test(file.name)) throw new Error("file_type")
  if (file.size > maxMarkdownBytes) throw new Error("file_size")

  let markdown: string
  try {
    markdown = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()).replace(/\r\n?/g, "\n")
  } catch {
    throw new Error("encoding")
  }
  if (!markdown.trim()) throw new Error("empty")

  const heading = /^(?:[ \t]*\n)* {0,3}#[ \t]+([^\n]+)\n(?:[ \t]*\n)*/.exec(markdown)
  const title = heading?.[1].trim().replace(/[ \t]+#+$/, "").trim()
  if (heading && title && (!currentTitle.trim() || title === currentTitle.trim())) {
    const body = markdown.slice(heading[0].length)
    if (!body.trim()) throw new Error("empty")
    return { title: currentTitle.trim() ? undefined : title, body }
  }
  return { body: markdown }
}
