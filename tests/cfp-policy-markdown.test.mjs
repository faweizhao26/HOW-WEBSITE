import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { test } from "node:test"
import vm from "node:vm"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"
import { getCFPGuide, getCFPState, parseCFPSettings } from "../src/lib/cfp/settings.ts"
import { isSiteImageUrl } from "../src/lib/content/article-images.ts"

const require = createRequire(import.meta.url)
function loadView(filename) {
  const source = readFileSync(new URL(`../src/components/content/${filename}.tsx`, import.meta.url), "utf8")
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  const context = { exports: {}, require: name => name === "@/components/ui/badge" ? { Badge: "span" }
    : name === "@/lib/cfp/settings" ? { getCFPState } : name === "@/lib/content/article-images" ? { isSiteImageUrl }
      : name === "./content-markdown" ? loadView("content-markdown") : require(name) }
  vm.runInNewContext(js, context)
  return context.exports
}
const { CFPPolicyGuide, CFPPolicyStatus } = loadView("cfp-policy-summary")

function render(settings, locale = "zh") {
  const guide = getCFPGuide(parseCFPSettings(settings), locale)
  return guide ? renderToStaticMarkup(createElement(CFPPolicyGuide, { guide, locale })) : ""
}

test("the compact status never renders the guide and an empty guide is not rendered", () => {
  const policy = parseCFPSettings({ cfp_deadline: "2099-01-02", cfp_intro: "Long guide" })
  const html = renderToStaticMarkup(createElement(CFPPolicyStatus, { policy, locale: "en" }))
  assert.match(html, /CFP open/)
  assert.match(html, /2099-01-02 23:59/)
  assert.doesNotMatch(html, /Long guide/)
  assert.equal(render({ cfp_intro: " \n ", cfp_requirements_zh: " " }), "")
})

test("CFP uses headings and lists for topics and preserves line breaks in existing plain text", () => {
  const html = render({
    cfp_intro_zh: "## 推荐议题方向\n\n### 01 PostgreSQL 内核\n\n- 查询优化\n- **复制机制**\n\n##",
    cfp_requirements_zh: "• 有技术深度\n• 有真实实践",
    cfp_review_notes_zh: "请查看[大会官网](https://example.test/)。",
    cfp_contact_email: "cfp@example.test",
  })
  assert.match(html, /<h[2-4][^>]*>推荐议题方向<\/h[2-4]>/)
  assert.match(html, /<ul[^>]*>[\s\S]*<li>查询优化<\/li>[\s\S]*<li><strong[^>]*>复制机制<\/strong><\/li>/)
  assert.match(html, /• 有技术深度\n• 有真实实践/)
  assert.match(html, /href="https:\/\/example.test\/"/)
  assert.match(html, /href="mailto:cfp@example.test"/)
  assert.doesNotMatch(html, /<h[2-6][^>]*>\s*<\/h[2-6]>/)
})

test("English Markdown uses only the English content and does not render raw HTML or unsafe links", () => {
  const html = render({
    cfp_intro_zh: "仅中文",
    cfp_intro: '## Suggested topics\n\n**Database internals**\n\n<a href="https://example.test/">Raw HTML</a>\n\n[Invalid link](javascript:example)\n\n![Remote image](https://example.test/image.png)',
  }, "en")
  assert.match(html, /<strong[^>]*>Database internals<\/strong>/)
  assert.doesNotMatch(html, /仅中文|<a\b|href="javascript:|<img\b/)
})
