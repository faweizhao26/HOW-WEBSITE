"use client"

import Image from "next/image"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { PrivacyConfirmation } from "@/components/privacy-confirmation"
import { Button } from "@/components/ui/button"
import { googleCallbackURL, isGoogleSignInEnabled } from "@/lib/auth/google"
import { authErrors } from "@/lib/auth/messages"
import { createClient } from "@/lib/supabase/client"

export function GoogleSignIn({ locale, redirect, disabled }: {
  locale: "en" | "zh"; redirect: string; disabled: boolean
}) {
  const [enabled, setEnabled] = useState(false)
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef(false)

  useEffect(() => {
    let active = true
    void isGoogleSignInEnabled(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      .then(value => { if (active) setEnabled(value) })
    return () => { active = false }
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled || disabled || !consent || pending.current) return
    pending.current = true
    setLoading(true)
    setFailed(false)
    try {
      const { data, error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: googleCallbackURL(window.location.origin, redirect), skipBrowserRedirect: true },
      })
      if (!error && data.url) {
        window.location.assign(data.url)
        return
      }
    } catch { /* Keep email sign-in and retry available if OAuth could not start. */ }
    pending.current = false
    setLoading(false)
    setFailed(true)
  }

  if (!enabled) return null
  const label = locale === "zh" ? "使用 Google 账号继续" : "Continue with Google"
  return (
    <form onSubmit={signIn} aria-label={label} aria-busy={loading} className="mt-5 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-700">
      <p className="text-sm text-zinc-600 dark:text-zinc-300">
        {locale === "zh" ? "使用 Google 登录时，我们会获取您的基本个人资料和邮箱地址。" : "Signing in with Google shares your basic profile and email address with HOW 2027."}
      </p>
      <PrivacyConfirmation id="google-privacy" locale={locale} checked={consent} disabled={disabled || loading} onChange={setConsent} />
      {failed && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{authErrors.google_auth_failed[locale]}</p>}
      <Button type="submit" variant="outline" disabled={disabled || loading} className="h-10 w-full gap-2.5 border-[#747775] bg-white text-[#1f1f1f] hover:bg-zinc-100 hover:text-[#1f1f1f] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-zinc-800">
        <Image src="/google-g.png" alt="" width={20} height={20} unoptimized className="shrink-0" />
        {loading ? (locale === "zh" ? "正在跳转..." : "Redirecting...") : label}
      </Button>
    </form>
  )
}
