import { z } from "zod"
import { createServerSupabase } from "@/lib/supabase/server"

const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (z.uuid().safeParse(id).success) {
    const client = await createServerSupabase()
    const { data, error } = await client.rpc("read_guest_proposal_photo", { p_proposal_id: id })
    if (!error && typeof data === "string" && data) {
      return new Response(new Uint8Array(Buffer.from(data, "base64")), {
        headers: { ...privateHeaders, "Content-Type": "image/jpeg" },
      })
    }
  }
  return new Response(null, { status: 404, headers: privateHeaders })
}
