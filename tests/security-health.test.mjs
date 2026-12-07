import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("next.config.ts configures baseline security headers without blocking same-origin admin preview", async () => {
  const { default: nextConfig } = await import("../next.config.ts")
  assert.equal(typeof nextConfig.headers, "function")
  const rules = await nextConfig.headers()
  const globalRule = rules.find(rule => rule.source === "/:path*")
  assert.ok(globalRule)
  const map = Object.fromEntries(globalRule.headers.map(h => [h.key, h.value]))
  assert.equal(map["X-Content-Type-Options"], "nosniff")
  assert.equal(map["Referrer-Policy"], "strict-origin-when-cross-origin")
  assert.equal(map["X-Frame-Options"], "SAMEORIGIN")
  assert.ok(map["Permissions-Policy"]?.includes("camera=()"))
})

test("health route returns uncached 200 OK and Dockerfile wires HEALTHCHECK to it", async () => {
  const { GET, dynamic } = await import("../src/app/api/health/route.ts")
  assert.equal(dynamic, "force-dynamic")
  const response = GET()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "no-store")
  assert.deepEqual(await response.json(), { status: "ok" })

  const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8")
  assert.match(dockerfile, /^HEALTHCHECK .*\/api\/health/ms)
})

test("chatbot widget supports light theme surfaces and accessible button labels", () => {
  const source = readFileSync(new URL("../src/components/chatbot.tsx", import.meta.url), "utf8")
  assert.ok(source.includes("bg-white dark:bg-zinc-900"))
  assert.ok(source.includes("bg-zinc-100 dark:bg-zinc-800"))
  assert.ok(source.includes('aria-label={open ? (locale === "zh" ? "关闭大会问答" : "Close conference FAQ")'))
})
