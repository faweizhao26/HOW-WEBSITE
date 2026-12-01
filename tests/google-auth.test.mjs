import assert from "node:assert/strict"
import { test } from "node:test"
import { createClient } from "@supabase/supabase-js"
import { googleCallbackURL, isGoogleSignInEnabled } from "../src/lib/auth/google.ts"

test("Google sign-in is available only when the project's public Auth settings enable it", async () => {
  const url = "https://auth.example.test"
  const enabled = data => isGoogleSignInEnabled(url, "test-publishable-key", async (input, init) => {
    assert.equal(String(input), `${url}/auth/v1/settings`)
    assert.equal(init.headers.apikey, "test-publishable-key")
    return Response.json(data)
  })
  assert.equal(await enabled({ external: { google: true } }), true)
  assert.equal(await enabled({ external: { google: false } }), false)
  assert.equal(await enabled({ external: { google: "true" } }), false)
  assert.equal(await isGoogleSignInEnabled(url, "test-publishable-key", async () => new Response(null, { status: 503 })), false)
  assert.equal(await isGoogleSignInEnabled(url, "test-publishable-key", async () => { throw new Error("offline") }), false)
})

test("Google uses the website callback and preserves only a safe local return path", async () => {
  const callback = googleCallbackURL("https://ivorysql.io", "/dashboard?tab=cfp#mine")
  const client = createClient("https://auth.example.test", "test-key", {
    auth: { flowType: "pkce", persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback } })
  assert.equal(error, null)
  const authorize = new URL(data.url)
  assert.equal(authorize.pathname, "/auth/v1/authorize")
  assert.equal(authorize.searchParams.get("provider"), "google")
  assert.equal(authorize.searchParams.get("code_challenge_method"), "s256")
  const target = new URL(authorize.searchParams.get("redirect_to"))
  assert.equal(target.origin + target.pathname, "https://ivorysql.io/auth/callback")
  assert.equal(target.searchParams.get("flow"), "google")
  assert.equal(target.searchParams.get("next"), "/dashboard?tab=cfp#mine")
  assert.equal(new URL(googleCallbackURL("https://ivorysql.io", "//outside.example")).searchParams.get("next"), "/")
})
