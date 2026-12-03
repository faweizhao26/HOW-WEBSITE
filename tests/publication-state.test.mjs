import assert from "node:assert/strict"
import { test } from "node:test"
import { getNewsLocaleState } from "../src/lib/content/publication-state.ts"

const draft = { title: "Announcement", title_zh: "大会通知", content: "Original", content_zh: "通知正文", cover_url: null }
const published = { ...draft, published_at_en: "2026-01-01", published_at_zh: null, cover_url_en: null, cover_url_zh: null }

test("edits to a Chinese draft do not mark the published English article as out of date", () => {
  const edited = { ...draft, content_zh: "更新正文" }
  assert.deepEqual(getNewsLocaleState(edited, published, "en"), {
    publishedAt: "2026-01-01", canPublish: true, hasPendingChanges: false,
  })
  assert.deepEqual(getNewsLocaleState(edited, published, "zh"), {
    publishedAt: null, canPublish: true, hasPendingChanges: false,
  })
})

test("a locale with incomplete copy cannot publish or overwrite a live version", () => {
  const state = getNewsLocaleState({ ...draft, content: "" }, published, "en")
  assert.equal(state.canPublish, false)
  assert.equal(state.hasPendingChanges, true)
  assert.equal(state.publishedAt, "2026-01-01")
  assert.equal(getNewsLocaleState({ ...draft, cover_url: "/cover.png" }, published, "en").hasPendingChanges, true)
})
