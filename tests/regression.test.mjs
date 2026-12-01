import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { renderAdminNavigation } from "./helpers/render-admin-navigation.mjs"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")

test("Supabase schema supports registration and profile fields used by the app", () => {
  const sql = read("supabase-schema.sql")

  for (const table of ["ticket_types", "channel_codes", "registrations"]) {
    assert.match(sql, new RegExp(`CREATE TABLE public\\.${table}\\b`))
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`))
  }

  for (const column of ["phone TEXT", "wechat TEXT", "avatar_url TEXT"]) {
    assert.match(sql, new RegExp(column))
  }

  assert.match(sql, /checked_in BOOLEAN NOT NULL DEFAULT false/)
  assert.match(sql, /Admins can manage registrations/)
  assert.match(sql, /GRANT SELECT ON public\.ticket_types TO anon, authenticated/)
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE ON public\.registrations TO authenticated/)
  assert.doesNotMatch(sql, /GRANT .*DELETE.*ON public\.registrations TO authenticated/)
  assert.doesNotMatch(sql, /GRANT .*INSERT.*ON public\.ticket_types TO anon/)
  assert.doesNotMatch(sql, /GRANT .*UPDATE.*ON public\.channel_codes TO anon/)
  assert.match(sql, /SECURITY DEFINER\s+SET search_path = public, auth/)
  assert.match(sql, /REVOKE EXECUTE ON FUNCTION public\.handle_new_user\(\) FROM PUBLIC, anon, authenticated/)
  assert.match(sql, /REVOKE EXECUTE ON FUNCTION public\.rls_auto_enable\(\) FROM PUBLIC, anon, authenticated/)
})

test("Next 16 proxy protects the admin routes without requiring sign-in for CFP", () => {
  assert.equal(existsSync(new URL("../src/proxy.ts", import.meta.url)), true)
  assert.equal(existsSync(new URL("../src/middleware.ts", import.meta.url)), false)

  const proxy = read("src/proxy.ts")
  assert.match(proxy, /export async function proxy/)
  assert.match(proxy, /matcher: \["\/admin\/:path\*"\]/)
  assert.doesNotMatch(proxy, /pathname\.startsWith\("\/cfp"\)/)
})

test("Header has working sign-out routes for desktop and mobile", () => {
  assert.equal(existsSync(new URL("../src/app/auth/signout/route.ts", import.meta.url)), true)

  const header = read("src/components/layout/header.tsx")
  assert.match(header, /action="\/auth\/signout"/)
  assert.equal([...header.matchAll(/<form action="\/auth\/signout" method="post" onSubmit=\{handleLogout\}>/g)].length, 2)
  assert.doesNotMatch(header, /href="#"\s+onClick=\{\(\) => \{\}\}/)
})

test("Locale-sensitive labels use the selected language", () => {
  const home = read("src/components/content/site-views.tsx")

  assert.match(home, /formatConferenceDateRange\(settings\.conference_date, locale\)/)
  assert.match(home, /content\.venue\.confirmed.*contentText\(content\.venue\.name, locale\).*conference\.venue\[locale\]/)
  assert.match(renderAdminNavigation("/admin", "zh"), /HOW 2027 管理后台/)
  assert.match(renderAdminNavigation("/admin", "en"), /HOW 2027 Admin/)
})

test("Conference dates and venue come from one canonical source", () => {
  const conference = read("src/lib/conference.ts")
  const home = read("src/components/content/site-views.tsx")
  const schedule = read("src/app/schedule/page.tsx")
  const countdown = read("src/components/countdown.tsx")
  const venue = read("src/app/venue/page.tsx") + home
  const chatbot = read("src/components/chatbot.tsx")

  assert.match(conference, /startDate: "2027-04-16"/)
  assert.match(conference, /endDate: "2027-04-18"/)
  assert.match(conference, /settingDate: "2027\.4\.16-4\.18"/)
  assert.match(conference, /dayCount: 3/)
  assert.match(conference, /会场待公布/)
  assert.doesNotMatch(conference, /Shungeng|舜耕|Shizhong|市中区|Shandong Hotel|山东大厦|Ma'anshan|马鞍山/)
  assert.match(schedule, /const days = \[\.\.\.conference\.days\]/)
  assert.match(countdown, /conference\.startDate/)
  assert.match(conference, /export function getConferenceStartDate/)
  assert.match(home, /getConferenceStartDate\(settings\.conference_date\)/)
  assert.match(venue, /getPublishedSiteContent\(\)/)
  assert.match(venue, /venue\.confirmed/)
  assert.match(chatbot, /getConferenceAnswer\(q, locale, currentPublished\)/)
  assert.doesNotMatch([conference, schedule, countdown, venue, chatbot].join("\n"), /2027-04-1[45]/)
})

test("Privacy page reads locale on the server to avoid hydration mismatch", () => {
  const privacy = read("src/app/privacy/page.tsx")

  assert.match(privacy, /import \{ cookies \} from "next\/headers"/)
  assert.match(privacy, /const locale = getLocale\(cookieStore\.get\("lang"\)\?\.value\)/)
  assert.doesNotMatch(privacy, /getLocaleFromCookie|useState/)
})

test("Attend placeholder content is wired into the public site", () => {
  assert.equal(existsSync(new URL("../src/app/attend/page.tsx", import.meta.url)), true)

  const translations = read("src/lib/i18n/translations.ts")
  const header = read("src/components/layout/header.tsx")
  const footer = read("src/components/layout/footer-view.tsx")
  const home = read("src/components/content/site-views.tsx")
  assert.match(read("src/app/page.tsx"), /<HomeView settings=\{settings\} content=\{content\}/)

  assert.match(translations, /attend: \{ en: "Attend", zh: "参会指南" \}/)
  assert.match(header, /href: "\/attend", key: "attend"/)
  assert.match(footer, /href="\/attend"/)
  assert.match(home, /ContentBlocks blocks=\{content\.home\.sections/)
  assert.match(read("src/lib/content/site-defaults.ts"), /"linkUrl": "\/attend"/)
})

test("Public site has a persistent day and night theme toggle", () => {
  assert.equal(existsSync(new URL("../src/components/layout/theme-toggle.tsx", import.meta.url)), true)

  const layout = read("src/app/layout.tsx")
  const header = read("src/components/layout/header.tsx")
  const styles = read("src/app/globals.css")
  const toggle = read("src/components/layout/theme-toggle.tsx")

  assert.match(layout, /theme = cookieStore\.get\("theme"\)\?\.value === "light" \? "light" : "dark"/)
  assert.match(layout, /className=\{theme\}/)
  assert.match(layout, /<Header locale=\{locale\} initialTheme=\{theme\} \/>/)
  assert.match(header, /import \{ ThemeToggle \} from "\.\/theme-toggle"/)
  assert.match(header, /<ThemeToggle initialTheme=\{initialTheme\} \/>/)
  assert.match(styles, /\.light \.bg-zinc-950/)
  assert.match(styles, /\.light \.bg-emerald-600\.text-white/)
  assert.match(styles, /\.light \.bg-gradient-to-br \.text-white/)
  assert.match(toggle, /localStorage\.setItem\("theme", nextTheme\)/)
  assert.match(toggle, /document\.cookie = `theme=\$\{nextTheme\}/)
})

test("Home page has explicit sharp light-mode styling", () => {
  const home = read("src/components/content/site-views.tsx")
  const countdown = read("src/components/countdown.tsx")

  assert.match(home, /border-y border-border bg-background/)
  assert.match(home, /text-zinc-950 dark:text-white/)
  assert.match(home, /bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-white/)
  assert.doesNotMatch(home, /blur-\[128px\]/)
  assert.match(countdown, /from-zinc-950 to-zinc-700 dark:from-white dark:to-zinc-300/)
})

test("Home page uses an interactive motion hero background", () => {
  assert.equal(existsSync(new URL("../src/components/home/hero-motion.tsx", import.meta.url)), true)

  const home = read("src/components/content/site-views.tsx")
  const motion = read("src/components/home/hero-motion.tsx")

  assert.match(home, /import \{ HeroMotion \} from "@\/components\/home\/hero-motion"/)
  assert.match(home, /<HeroMotion \/>/)
  assert.match(motion, /<canvas/)
  assert.match(motion, /requestAnimationFrame/)
  assert.match(motion, /window\.addEventListener\("pointermove"/)
  assert.match(motion, /pointer-events-none/)
  assert.match(motion, /targetX/)
  assert.match(motion, /glowRef/)
  assert.match(motion, /data-testid="hero-pointer-glow"/)
  assert.match(motion, /dataset\.motionReady = "true"/)
  assert.match(motion, /translate3d/)
  assert.match(motion, /mix-blend-screen/)
  assert.match(motion, /prefers-reduced-motion/)
})

test("Sponsor recruitment contact is visible on public sponsor surfaces", () => {
  const views = read("src/components/content/site-views.tsx")
  const chatbot = read("src/components/chatbot.tsx")
  const footer = read("src/components/layout/footer-view.tsx")
  const conduct = read("src/app/code-of-conduct/page.tsx")
  const privacy = read("src/app/privacy/page.tsx")
  const settings = read("src/app/admin/settings/page.tsx")

  assert.match(views, /contacts\.sponsor \|\| site\.settings\.contact_email/)
  assert.match(views, /page === "attend" \? content\.contacts\.sponsor \|\| settings\.contact_email/)
  assert.match(read("src/app/sponsors/page.tsx"), /<SponsorsView sponsors=\{result\}/)
  assert.match(read("src/app/attend/page.tsx"), /<SitePageView page="attend"/)
  for (const source of [chatbot, conduct, privacy, settings, read("src/lib/content/settings.ts")]) {
    assert.doesNotMatch(source, /conference@how2027\.org/)
  }
  assert.match(read("src/lib/content/settings.ts"), /faweizhao26@gmail\.com/)
  assert.match(read("src/components/content/content-blocks.tsx"), /mailto:\$\{email\}/)
  assert.match(footer, /settings\.contact_email/)
})

test("Sponsor logos render on a theme-neutral safe surface", () => {
  const sponsors = read("src/components/content/site-views.tsx")
  const adminSponsors = read("src/app/admin/sponsors/page.tsx")
  const styles = read("src/app/globals.css")

  for (const source of [sponsors, adminSponsors]) {
    assert.match(source, /sponsor-logo-surface/)
    assert.match(source, /sponsor-logo-image/)
  }
  assert.match(styles, /\.sponsor-logo-surface/)
  assert.match(styles, /\.sponsor-logo-image/)
  assert.match(styles, /drop-shadow\(0 1px 1px rgb\(0 0 0 \/ 0\.45\)\)/)
})

test("Unannounced content is honest without calling published content fictional", () => {
  const schedule = read("src/app/schedule/page.tsx")
  const chatbot = read("src/components/chatbot.tsx")
  const updates = read("src/app/updates/page.tsx")

  assert.match(schedule, /The program will be announced once confirmed/)
  assert.match(schedule, /正式议程将在确认后公布/)
  assert.match(read("src/lib/content/conference-faq.ts"), /The Speakers page lists announced speakers/)
  assert.doesNotMatch(chatbot, /provisional agenda|占位信息|占位示例/)
  assert.doesNotMatch(chatbot, /IvorySQL, Supabase, Alibaba Cloud, AWS, GitLab, ByteDance/)
  assert.match(updates, /planning updates will appear here/i)
})
