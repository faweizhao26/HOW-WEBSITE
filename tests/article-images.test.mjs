import assert from "node:assert/strict"
import { test } from "node:test"
import { insertArticleImage, isSiteImageUrl } from "../src/lib/content/article-images.ts"

const project = "https://storage.example.test"
const path = "/storage/v1/object/public/conference-media/site-content/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.png"

test("article images only render public image objects in the site's own managed storage", () => {
  assert.equal(isSiteImageUrl(project + path, project), true)
  for (const url of [
    "https://external.example.test" + path,
    "https://storage.example.test.evil.test" + path,
    project + path.replace(".png", ".svg"),
    project + path.replace("site-content", "private"),
    project + path + "?proxy=1",
    "data:image/png;base64,test",
  ]) assert.equal(isSiteImageUrl(url, project), false, url)
})

test("inserting an image preserves the surrounding draft and Markdown-escapes its description", () => {
  const body = "第一段\n第二段"
  const image = `![开幕\\[合照\\]](<${project}${path}>)`
  const result = insertArticleImage(body, body.indexOf("第", 1), project + path, "开幕[合照].png")
  assert.equal(result.body, `第一段\n\n${image}\n\n第二段`)
  assert.equal(result.body.slice(result.caret), "第二段")
})
