import assert from "node:assert/strict"
import { test } from "node:test"
import { readNewsMarkdown } from "../src/lib/admin/news-markdown-import.ts"

test("Markdown import fills an empty title and keeps the remaining body editable", async () => {
  const file = new File(["\uFEFF# 征稿开启\r\n\r\n## 投稿时间\r\n\r\n- **正文**\r\n"], "announcement.MD")
  assert.deepEqual(await readNewsMarkdown(file, ""), {
    title: "征稿开启", body: "## 投稿时间\n\n- **正文**\n",
  })
  assert.deepEqual(await readNewsMarkdown(file, "已有标题"), {
    body: "# 征稿开启\n\n## 投稿时间\n\n- **正文**\n",
  })
})

test("unsupported, oversized, empty, or non-UTF-8 files are not imported", async () => {
  await assert.rejects(readNewsMarkdown(new File(["abc"], "article.pdf"), ""), /file_type/)
  await assert.rejects(readNewsMarkdown(new File(["a".repeat(524289)], "article.md"), ""), /file_size/)
  await assert.rejects(readNewsMarkdown(new File([" \n "], "article.markdown"), ""), /empty/)
  await assert.rejects(readNewsMarkdown(new File([new Uint8Array([255, 0])], "article.md"), ""), /encoding/)
})
