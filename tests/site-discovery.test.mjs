import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync, existsSync } from "node:fs"

const location = new URL("../src/lib/seo/metadata.ts", import.meta.url)
const api = async () => {
  assert.ok(existsSync(location), "Public pages need a localized metadata source")
  return import(location.href)
}

test("public page metadata has distinct bilingual titles and canonical share URLs without query credentials", async () => {
  const { publicPagePaths, optionalPublicPagePaths, buildPageMetadata } = await api()
  const allPaths = [...publicPagePaths, ...optionalPublicPagePaths]
  for (const locale of ["zh", "en"]) {
    const titles = new Set()
    for (const path of allPaths) {
      const meta = buildPageMetadata(path, locale)
      assert.ok(meta.title && meta.description)
      titles.add(meta.title)
      assert.equal(meta.alternates.canonical, `https://how-website.vercel.app${path}`)
      assert.equal(meta.openGraph.url, meta.alternates.canonical)
      assert.equal(meta.openGraph.title, meta.title)
      assert.equal(meta.openGraph.description, meta.description)
      assert.equal(meta.openGraph.locale, locale === "zh" ? "zh_CN" : "en_US")
      assert.equal(meta.twitter.card, "summary_large_image")
      assert.equal(meta.twitter.images[0], "https://how-website.vercel.app/opengraph-image")
      assert.deepEqual(meta.robots, { index: true, follow: true })
    }
    assert.equal(titles.size, allPaths.length)
  }
  assert.notEqual(buildPageMetadata("/about", "zh").title, buildPageMetadata("/about", "en").title)
  assert.notEqual(buildPageMetadata("/cfp", "zh").title, buildPageMetadata("/cfp", "en").title)
  assert.notEqual(buildPageMetadata("/speaker-guide", "zh").title, buildPageMetadata("/speaker-guide", "en").title)
  assert.notEqual(buildPageMetadata("/media", "zh").title, buildPageMetadata("/media", "en").title)
  assert.equal(buildPageMetadata("/about", "zh", { indexable: false }).robots.index, false)
})

test("canonical origin is explicit, valid and never derived from a preview or request host", async () => {
  const { siteOrigin } = await api()
  assert.equal(siteOrigin("https://ivorysql.io/"), "https://ivorysql.io")
  assert.equal(siteOrigin("https://conference.example.test/"), "https://conference.example.test")
  for (const value of ["http://example.test", "https://user:pass@example.test", "https://example.test/private", "https://example.test/?access_token=secret", "invalid"]) assert.throws(() => siteOrigin(value))
})

test("metadata exports cover public pages and gated outreach pages; private pages inherit noindex", async () => {
  const { publicPagePaths, optionalPublicPagePaths } = await api()
  for (const path of publicPagePaths) {
    const dir = path === "/" ? "" : path
    const pageUrl = new URL(`../src/app${dir}/page.tsx`, import.meta.url)
    const layoutUrl = new URL(`../src/app${dir}/layout.tsx`, import.meta.url)
    const source = existsSync(layoutUrl) && !readFileSync(pageUrl, "utf8").includes("generateMetadata")
      ? readFileSync(layoutUrl, "utf8")
      : readFileSync(pageUrl, "utf8")
    assert.match(source, /export (?:async )?function generateMetadata/)
    assert.ok(source.includes(`pageMetadata("${path}")`))
  }
  for (const path of optionalPublicPagePaths) {
    const source = readFileSync(new URL(`../src/app${path}/page.tsx`, import.meta.url), "utf8")
    assert.match(source, /export async function generateMetadata/)
    assert.ok(source.includes(`buildPageMetadata("${path}"`))
    assert.ok(source.includes("outreachPageVisible"))
  }
  const root = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8")
  assert.match(root, /robots: \{ index: false, follow: false \}/)
})

test("sitemap and robots contain only public canonical routes and no fabricated language URLs", async () => {
  const { publicPagePaths, buildSitemapEntries } = await api()
  const sitemap = await (await import("../src/app/sitemap.ts")).default()
  const robots = (await import("../src/app/robots.ts")).default()
  assert.deepEqual(sitemap.map(x => x.url), publicPagePaths.map(path => `https://how-website.vercel.app${path}`))
  for (const item of sitemap) {
    assert.equal(item.alternates, undefined, "Cookie-only locales do not have separate crawlable URLs")
    assert.equal(item.lastModified, undefined, "Do not claim every build changed published content")
  }
  assert.equal(robots.sitemap, "https://how-website.vercel.app/sitemap.xml")
  assert.ok(robots.rules.disallow.includes("/api/"))
  for (const path of ["/admin", "/auth", "/profile", "/cfp"]) assert.ok(!robots.rules.disallow.includes(path), "HTML routes must be crawlable so their noindex or login redirect can be read")
  assert.ok(!publicPagePaths.some(x => /^\/(admin|auth|profile)/.test(x)))

  const dynamicEntries = buildSitemapEntries({
    origin: "https://ivorysql.io",
    extraPaths: ["/speaker-guide", "/media", "/media"],
    newsItems: [
      { id: "11111111-1111-4111-8111-111111111111", published_at_zh: "2026-12-01T00:00:00Z", published_at_en: "2026-12-03T00:00:00Z" },
      { id: "22222222-2222-4222-8222-222222222222", published_at_zh: null, published_at_en: null },
    ],
  })
  assert.ok(dynamicEntries.some(x => x.url === "https://ivorysql.io/cfp" && x.lastModified === undefined))
  assert.ok(dynamicEntries.some(x => x.url === "https://ivorysql.io/speaker-guide" && x.lastModified === undefined))
  assert.equal(dynamicEntries.filter(x => x.url === "https://ivorysql.io/media").length, 1)
  assert.deepEqual(
    dynamicEntries.find(x => x.url === "https://ivorysql.io/updates/11111111-1111-4111-8111-111111111111"),
    { url: "https://ivorysql.io/updates/11111111-1111-4111-8111-111111111111", lastModified: "2026-12-03T00:00:00Z" },
  )
  assert.equal(dynamicEntries.some(x => x.url.includes("22222222-2222-4222-8222-222222222222")), false)
})

test("preview deployments, mock previews, and DISABLE_INDEXING disable indexing and omit the public sitemap", async () => {
  const { indexingEnabled } = await api()
  const { default: sitemap } = await import("../src/app/sitemap.ts")
  const { default: robots } = await import("../src/app/robots.ts")
  const keys = ["VERCEL_ENV", "NEXT_PUBLIC_CONTENT_MODE", "DISABLE_INDEXING"]
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]))
  try {
    for (const [environment, mode, disableIndexing] of [
      ["preview", "supabase", undefined],
      ["production", "mock", undefined],
      ["production", "supabase", "true"],
      ["production", "supabase", "1"],
    ]) {
      if (environment === undefined) delete process.env.VERCEL_ENV
      else process.env.VERCEL_ENV = environment
      if (mode === undefined) delete process.env.NEXT_PUBLIC_CONTENT_MODE
      else process.env.NEXT_PUBLIC_CONTENT_MODE = mode
      if (disableIndexing === undefined) delete process.env.DISABLE_INDEXING
      else process.env.DISABLE_INDEXING = disableIndexing
      assert.equal(indexingEnabled(), false)
      assert.deepEqual(await sitemap(), [])
      assert.deepEqual(robots(), { rules: { userAgent: "*", disallow: "/" } })
    }
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})
