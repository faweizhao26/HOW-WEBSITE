import assert from "node:assert/strict"
import { test } from "node:test"
const api = await import("../src/lib/content/conference-faq.ts").catch(() => ({}))
const contentApi = await import("../src/lib/content/site-content.ts").catch(() => ({}))
test("FAQ canonical facts follow released venue, contact and CFP closure", () => {
  assert.equal(typeof api.getConferenceAnswer, "function")
  const content = contentApi.parseSiteContent({})
  content.venue.confirmed = true
  content.venue.name = { en: "QA venue", zh: "测试场地" }
  const settings = { conference_date: "2027.4.16-4.18", conference_location: "Jinan", conference_location_zh: "济南", contact_email: "qa@example.test", cfp_enabled: "false" }
  const published = { content, settings }
  assert.match(api.getConferenceAnswer("会场", "zh", published), /测试场地/)
  assert.match(api.getConferenceAnswer("联系", "zh", published), /qa@example.test/)
  assert.match(api.getConferenceAnswer("投稿", "zh", published), /关闭/)
  content.venue.confirmed = false
  assert.doesNotMatch(api.getConferenceAnswer("会场", "zh", published), /测试场地/)
  assert.match(api.getConferenceAnswer("城市", "zh", published), /济南/)
  assert.match(api.getConferenceAnswer("城市", "zh", published), /会场待公布/)
  assert.match(api.getConferenceAnswer("Which city is HOW 2027 in?", "en", published), /Jinan/)
})
test("custom literal keywords and disabled answers use the released content only", () => {
  const content = contentApi.parseSiteContent({})
  content.faq.items = [{ id: "qa", keywords: ["a+b"], answer: { en: "Custom answer", zh: "自定义答案" }, enabled: true }]
  const published = { content, settings: { contact_email: "qa@example.test" } }
  assert.equal(api.getConferenceAnswer("a+b", "zh", published), "自定义答案")
  assert.notEqual(api.getConferenceAnswer("ab", "zh", published), "自定义答案")
  content.faq.items[0].enabled = false
  assert.notEqual(api.getConferenceAnswer("a+b", "zh", published), "自定义答案")
  assert.match(api.getConferenceAnswer("日期", "zh", null), /暂时/)
})

test("FAQ refreshing requests a no-store published snapshot and rejects unavailable responses", async () => {
  assert.equal(typeof api.loadConferenceFAQ, "function")
  const value = contentApi.parseSiteContent({})
  let options
  const result = await api.loadConferenceFAQ(async (url, init) => { assert.equal(url, "/api/conference-content"); options = init; return Response.json({ status: "ready", content: value, settings: { contact_email: "qa@example.test" } }) })
  assert.equal(options.cache, "no-store")
  assert.equal(result.settings.contact_email, "qa@example.test")
  await assert.rejects(api.loadConferenceFAQ(async () => Response.json({ status: "error" }, { status: 503 })))
})

test("the homepage FAQ is hidden until enabled, and never inherits chat answers or built-in questions", () => {
  const content = contentApi.parseSiteContent({})
  content.faq.items = [
    { id: "custom", enabled: true, keywords: ["Lunch arrangements", "午餐安排"], answer: { en: "Bring your own lunch", zh: "午餐请自行安排" } },
  ]
  assert.deepEqual(api.getBrowsableFAQ("en", content), [])
  const item = { id: "public", enabled: true, question: { en: "Can I attend without a laptop?", zh: "需要带电脑吗？" }, answer: { en: "No.", zh: "不需要。" } }
  const second = { ...item, id: "chinese", question: { en: "", zh: "需要带证件吗？" } }
  const hidden = { ...item, id: "hidden", enabled: false }
  content.home.faq = { enabled: true, items: [second, hidden, item] }
  const published = contentApi.parseSiteContent({ site_content: JSON.stringify(content) })
  assert.deepEqual(api.getBrowsableFAQ("zh", published).map(row => row.id), ["chinese", "public"])
  assert.deepEqual(api.getBrowsableFAQ("en", published), [{ id: "public", question: item.question.en, answer: item.answer.en }])
  assert.equal(api.getConferenceAnswer("Lunch arrangements", "en", { content: published, settings: {} }), "Bring your own lunch")
  published.home.faq.enabled = false
  assert.deepEqual(api.getBrowsableFAQ("zh", published), [])
})
