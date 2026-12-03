import { cookies } from "next/headers"
import { getLocale } from "@/lib/i18n/utils"
import { UpdatesBackLink } from "../update-ui"

export default async function UpdateNotFound() {
  const locale = getLocale((await cookies()).get("lang")?.value)
  return <div className="mx-auto max-w-3xl space-y-4 px-4 py-12 sm:px-6">
    <UpdatesBackLink locale={locale} />
    <h1 className="text-2xl font-semibold">{locale === "zh" ? "未找到这篇动态" : "Update not found"}</h1>
  </div>
}
