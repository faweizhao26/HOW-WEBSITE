import Markdown, { type AllowElement, type Components } from "react-markdown"
import Image from "next/image"
import { isSiteImageUrl } from "@/lib/content/article-images"

const sectionHeading: Components["h2"] = ({ children }) => <h2 className="text-lg font-semibold text-foreground">{children}</h2>
const topicHeading: Components["h3"] = ({ children }) => <h3 className="pt-1 text-base font-semibold text-foreground">{children}</h3>
const detailHeading: Components["h4"] = ({ children }) => <h4 className="pt-1 font-semibold text-foreground">{children}</h4>
const markdownComponents: Components = {
  h1: sectionHeading,
  h2: sectionHeading,
  h3: topicHeading,
  h4: detailHeading,
  h5: detailHeading,
  h6: detailHeading,
  p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  a: ({ href, children }) => href ? <a href={href} className="text-emerald-700 underline underline-offset-4 dark:text-emerald-400">{children}</a> : <span>{children}</span>,
  blockquote: ({ children }) => <blockquote className="space-y-2 border-l-2 pl-3">{children}</blockquote>,
  pre: ({ children }) => <pre className="overflow-x-auto rounded-md bg-muted p-3">{children}</pre>,
}
const sectionComponents: Components = { ...markdownComponents, h1: topicHeading, h2: topicHeading, h3: detailHeading }
const articleComponents: Components = {
  ...markdownComponents,
  img: ({ src, alt }) => typeof src === "string" && isSiteImageUrl(src)
    ? <Image src={src} alt={alt ?? ""} width={960} height={540} unoptimized className="my-4 block h-auto w-auto max-w-full rounded-md" />
    : null,
}

const hasContent: AllowElement = element => !/^h[1-6]$/.test(element.tagName)
  || element.children.some(child => child.type !== "text" || child.value.trim())

export function ContentMarkdown({ text, nested = false, articleImages = false, className = "text-sm leading-6 text-foreground/85" }: {
  text: string; nested?: boolean; articleImages?: boolean; className?: string
}) {
  return <div className={`min-w-0 space-y-3 [overflow-wrap:anywhere] ${className}`}>
    <Markdown skipHtml disallowedElements={articleImages ? undefined : ["img"]} allowElement={hasContent}
      components={articleImages ? articleComponents : nested ? sectionComponents : markdownComponents}>{text}</Markdown>
  </div>
}
