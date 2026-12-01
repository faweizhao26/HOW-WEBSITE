"use client"

import Link from "next/link"
import { useMemo, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLocale } from "@/lib/i18n/provider"
import { createClient } from "@/lib/supabase/client"
import { isMockMode } from "@/lib/utils"
import {
  eventKeyPattern, maxImportRows, prepareRegistrationImport, registrationImportFields, suggestRegistrationColumns,
  type ColumnMapping, type ImportField, type ImportIssueCode, type ImportTable,
} from "@/lib/admin/registration-import"
import { readImportSheet, readRegistrationImportFile, type ImportSheet } from "@/lib/admin/registration-import-file"

const messages = {
  required: { zh: "缺少必填值", en: "Required value is missing" },
  too_long: { zh: "内容超出长度上限", en: "Value is too long" },
  invalid_email: { zh: "邮箱格式不正确", en: "Email format is invalid" },
  invalid_phone: { zh: "手机号格式不正确", en: "Phone format is invalid" },
  invalid_ticket: { zh: "票编号格式不正确，请在 Excel 中保留为文本", en: "Invalid ticket ID. Keep this column as text in Excel." },
  invalid_status: { zh: "无法识别状态，请核对源表中的值", en: "Unknown status. Check the value in the source file." },
  duplicate_ticket: { zh: "此票编号在文件中重复", en: "Ticket ID is repeated in the file" },
} satisfies Record<ImportIssueCode, { zh: string; en: string }>

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
const back = "/admin/registrations"

export default function RegistrationImportPage() {
  const locale = useLocale()
  const mock = isMockMode()
  const t = (zh: string, en: string) => locale === "zh" ? zh : en
  const [filename, setFilename] = useState("")
  const [sheets, setSheets] = useState<ImportSheet[]>([])
  const [sheetIndex, setSheetIndex] = useState(0)
  const [table, setTable] = useState<ImportTable | null>(null)
  const [mapping, setMapping] = useState<ColumnMapping>({})
  const [eventKey, setEventKey] = useState("")
  const [loading, setLoading] = useState(false)
  const [review, setReview] = useState(false)
  const [confirmedList, setConfirmedList] = useState(false)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [processed, setProcessed] = useState<number | null>(null)
  const pending = useRef(false)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const preview = useMemo(() => table ? prepareRegistrationImport(table, mapping) : null, [table, mapping])

  function selectSheet(list: ImportSheet[], index: number) {
    setSheetIndex(index)
    setReview(false)
    setConfirmedList(false)
    setError("")
    try {
      const next = readImportSheet(list[index])
      setTable(next)
      setMapping(suggestRegistrationColumns(next.headers))
    } catch (cause) {
      setTable(null)
      setMapping({})
      setError(cause instanceof Error && cause.message === "too_many_rows"
        ? t(`单次最多导入 ${maxImportRows} 条，请拆成多个文件。`, `Split the file into batches of at most ${maxImportRows} rows.`)
        : t("找不到有效表头或数据行，请检查工作表。", "No valid headers or data rows were found in this sheet."))
    }
  }

  async function openFile(file: File) {
    setLoading(true)
    setFilename(file.name)
    setSheets([])
    setTable(null)
    setReview(false)
    setError("")
    try {
      const next = await readRegistrationImportFile(file)
      setSheets(next)
      selectSheet(next, 0)
    } catch (cause) {
      setError(cause instanceof Error && cause.message === "file_size"
        ? t("请选择不超过 5 MB 的非空文件。", "Select a nonempty file no larger than 5 MB.")
        : t("无法读取文件。请使用 .xlsx 或逗号分隔的 .csv 文件。", "Could not read the file. Use an .xlsx or comma-separated .csv file."))
    } finally { setLoading(false) }
  }

  function changeColumn(key: ImportField, value: string) {
    setMapping(current => ({ ...current, [key]: value === "" ? undefined : Number(value) }))
    setReview(false)
    setConfirmedList(false)
    setError("")
  }

  async function commitImport() {
    if (mock || pending.current || !preview || preview.missing.length || preview.invalidMapping || preview.issues.length ||
      !preview.rows.length || !eventKeyPattern.test(eventKey.trim()) || (mapping.status === undefined && !confirmedList)) return
    pending.current = true
    setSaving(true)
    setError("")
    try {
      const { data, error } = await createClient().rpc("import_external_registrations", { p_event_key: eventKey.trim(), p_rows: preview.rows })
      if (error?.code === "PGRST202") {
        setError(t("当前数据库还未启用名单导入。", "The database is not ready for registration imports."))
      } else if (error || data !== preview.rows.length) {
        setError(t("导入未确认成功。请核对名单后重试；重复票编号不会新增记录。", "Import could not be confirmed. Check the list and retry; matching ticket IDs will not create duplicates."))
      } else setProcessed(data)
    } catch {
      setError(t("导入未确认成功，请检查网络后重试。", "Import could not be confirmed. Check the network and retry."))
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  if (processed !== null) return <div className="max-w-3xl space-y-4">
    <h1 className="flex items-center gap-2 text-2xl font-bold"><CheckCircle2 className="size-5 text-emerald-600" />{t("名单导入完成", "Registration import complete")}</h1>
    <p role="status">{t(`已处理 ${processed} 条记录，保留已有签到状态。`, `Processed ${processed} records. Existing check-ins were kept.`)}</p>
    <Button render={<Link href={back} />} nativeButton={false}><ArrowLeft />{t("返回报名管理", "Back to registrations")}</Button>
  </div>

  return <div className="max-w-5xl space-y-6">
    <div className="space-y-2">
      <Button variant="ghost" size="sm" className="-ml-2" disabled={saving} render={<Link href={back} />} nativeButton={false}><ArrowLeft />{t("报名管理", "Registrations")}</Button>
      <h1 className="text-2xl font-bold">{t("导入报名名单", "Import registrations")}</h1>
    </div>
    <section className="space-y-4 border-t pt-5" aria-busy={loading}>
      <h2 className="text-lg font-semibold">{t("1. 名单文件", "1. Registration file")}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="registration-import-file">{t("上传文件（CSV / Excel）", "Upload CSV / Excel")}</Label>
          <Input id="registration-import-file" type="file" accept=".csv,.xlsx" disabled={loading || saving} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ""
            if (file) void openFile(file)
          }} />
          {filename && <p className="break-all text-sm text-muted-foreground">{filename}</p>}
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="registration-import-event">{t("来源活动编号", "Source event ID")}</Label>
          <Input id="registration-import-event" value={eventKey} disabled={saving} placeholder="HOW-2027" maxLength={80}
            aria-invalid={!!eventKey && !eventKeyPattern.test(eventKey.trim())} onChange={event => { setEventKey(event.target.value); setReview(false) }} />
          {eventKey && !eventKeyPattern.test(eventKey.trim())
            ? <p className="text-sm text-red-700 dark:text-red-300">{t("编号只能包含英文字母、数字、短横线、下划线或点。", "Use letters, numbers, hyphens, underscores or periods.")}</p>
            : <p className="text-sm text-muted-foreground">{t("同一场活动重复导入时，使用相同编号。", "Use the same ID each time you import for this event.")}</p>}
        </div>
      </div>
      {sheets.length > 1 && <div className="max-w-md space-y-2"><Label htmlFor="registration-import-sheet">{t("工作表", "Worksheet")}</Label>
        <select id="registration-import-sheet" className={selectClass} disabled={saving} value={sheetIndex} onChange={event => selectSheet(sheets, Number(event.target.value))}>
          {sheets.map((sheet, index) => <option key={index} value={index}>{sheet.label}</option>)}
        </select>
      </div>}
      {loading && <p role="status" className="text-sm text-muted-foreground">{t("正在读取名单…", "Reading file…")}</p>}
    </section>

    {table && <section className="space-y-4 border-t pt-5">
      <h2 className="text-lg font-semibold">{t("2. 匹配字段", "2. Match columns")}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {registrationImportFields.map(field => {
          const column = mapping[field.key]
          const sample = column === undefined ? "" : table.rows.find(row => row.cells[column]?.trim())?.cells[column]?.trim()
          return <div key={field.key} className="min-w-0 space-y-2">
            <Label htmlFor={`registration-import-${field.key}`}>{field.label[locale]}{field.required && " *"}</Label>
            <select id={`registration-import-${field.key}`} className={selectClass} disabled={saving} value={column ?? ""} onChange={event => changeColumn(field.key, event.target.value)}>
              <option value="">{field.required ? t("选择文件列", "Choose a file column") : t("不导入", "Do not import")}</option>
              {table.headers.map((header, index) => <option key={index} value={index} disabled={registrationImportFields.some(other => other.key !== field.key && mapping[other.key] === index)}>
                {index + 1}. {header || t("未命名列", "Unnamed column")}
              </option>)}
            </select>
            {sample && <p className="truncate text-xs text-muted-foreground" title={sample}>{sample}</p>}
          </div>
        })}
      </div>
      <Button type="button" variant="outline" disabled={saving || !preview || !!preview.missing.length || preview.invalidMapping || !eventKeyPattern.test(eventKey.trim())} onClick={() => {
        setError("")
        setReview(true)
        requestAnimationFrame(() => reviewHeading.current?.focus())
      }}>{t("预览导入", "Preview import")}<ArrowRight /></Button>
    </section>}

    {review && preview && <section className="space-y-4 border-t pt-5" aria-busy={saving}>
      <h2 ref={reviewHeading} tabIndex={-1} className="text-lg font-semibold">{t("3. 预览并确认", "3. Review and confirm")}</h2>
      <p className="text-sm">{t(`${preview.rows.length} 条待导入 · ${preview.skipped} 条因待支付或审核等状态跳过`, `${preview.rows.length} ready · ${preview.skipped} skipped due to pending or ineligible status`)}</p>
      {preview.issues.length > 0 && <div role="alert" className="space-y-2 text-sm text-red-700 dark:text-red-300">
        <p className="font-semibold">{t(`发现 ${preview.issues.length} 项错误，修正后才能导入。`, `Fix ${preview.issues.length} issues before importing.`)}</p>
        <ul className="list-disc space-y-1 pl-5">
          {preview.issues.slice(0, 20).map(({ line, field, code }, index) => <li key={index}>
            {t(`第 ${line} 行`, `Row ${line}`)} · {registrationImportFields.find(item => item.key === field)?.label[locale]}：{messages[code][locale]}
          </li>)}
        </ul>
        {preview.issues.length > 20 && <p>{t("仅列出前 20 项。", "Showing the first 20 issues.")}</p>}
      </div>}
      {preview.rows.length > 0 && <div className="max-w-full overflow-x-auto border-b">
        <table className="w-full min-w-[38rem] table-fixed text-left text-sm">
          <caption className="mb-2 text-left text-xs text-muted-foreground">{t("前 10 条匹配结果", "First 10 matched rows")}</caption>
          <thead><tr className="bg-muted">{registrationImportFields.map(field => <th scope="col" key={field.key} className="px-2 py-2 font-medium">{field.label[locale]}</th>)}</tr></thead>
          <tbody>{preview.rows.slice(0, 10).map(row => <tr key={row.ticket} className="border-t">
            {registrationImportFields.map(({ key }) => <td key={key} className="px-2 py-2 align-top [overflow-wrap:anywhere]">
              {key === "status" ? row.status === "cancelled" ? t("已取消", "Cancelled") : row.status === "confirmed" ? t("已确认", "Confirmed") : "—" : row[key] || "—"}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>}
      {mapping.status === undefined && <label className="flex max-w-2xl items-start gap-2 text-sm">
        <input type="checkbox" disabled={saving} checked={confirmedList} onChange={event => setConfirmedList(event.target.checked)} className="mt-1 size-4 shrink-0 accent-emerald-600" />
        {t("未映射状态列，我确认名单中的新增记录都是有效票。已有记录的状态保持不变。", "No status column is mapped. I confirm that new entries are valid tickets. Existing statuses will be kept.")}
      </label>}
      {mock && <p className="text-sm text-muted-foreground">{t("演示模式：仅预览，不写入数据库。", "Demo mode: preview only; no changes are saved.")}</p>}
      <Button type="button" onClick={() => void commitImport()} disabled={mock || saving || !!preview.issues.length || !preview.rows.length || (mapping.status === undefined && !confirmedList)}>
        {saving ? <LoaderCircle className="animate-spin" /> : <FileUp />}{saving ? t("正在导入…", "Importing…") : t("确认导入", "Confirm import")}
      </Button>
    </section>}
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
  </div>
}
