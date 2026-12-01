import { z } from "zod"

export const maxImportRows = 2000
const maxImportColumns = 100

export const registrationImportFields = [
  { key: "name", label: { zh: "参会者姓名", en: "Attendee name" }, required: true, aliases: ["参会者姓名", "参会人", "姓名", "参加者姓名", "报名人姓名", "Attendee name", "Name", "Full name"] },
  { key: "ticket", label: { zh: "单张票编号", en: "Unique ticket ID" }, required: true, aliases: ["电子票编号", "票码", "票号", "票券编号", "票券号", "电子票号", "票号 ID", "验票码", "报名编号", "Ticket ID", "Ticket number", "Ticket code", "Attendee ID"] },
  { key: "email", label: { zh: "联系邮箱", en: "Email" }, required: false, aliases: ["联系邮箱", "邮箱", "电子邮箱", "电子邮件", "报名邮箱", "Email", "E-mail", "Email address"] },
  { key: "phone", label: { zh: "手机号", en: "Phone" }, required: false, aliases: ["手机号", "手机", "联系电话", "手机号码", "电话", "Phone", "Phone number", "Mobile", "Mobile number"] },
  { key: "company", label: { zh: "单位", en: "Organization" }, required: false, aliases: ["公司", "公司名称", "单位", "单位名称", "组织", "机构", "Organization", "Company", "Employer"] },
  { key: "position", label: { zh: "职位", en: "Job title" }, required: false, aliases: ["职位", "职务", "岗位", "Job title", "Position", "Role"] },
  { key: "ticket_type", label: { zh: "票种", en: "Ticket type" }, required: false, aliases: ["票种", "票种名称", "门票类型", "票类", "Ticket type", "Ticket category"] },
  { key: "status", label: { zh: "报名状态", en: "Registration status" }, required: false, aliases: ["报名状态", "票状态", "订单状态", "支付状态", "状态", "Status", "Registration status", "Ticket status", "Order status"] },
] as const

export type ImportField = typeof registrationImportFields[number]["key"]
export type ColumnMapping = Partial<Record<ImportField, number>>
export type ImportTable = { headers: string[]; rows: { cells: string[]; line: number }[] }
type RegistrationStatus = "confirmed" | "cancelled"
export type ExternalRegistrationRow = {
  ticket: string; name: string; email: string | null; phone: string | null; company: string | null
  position: string | null; ticket_type: string | null; status: RegistrationStatus | null
}
export type ImportIssueCode = "required" | "too_long" | "invalid_email" | "invalid_phone" | "invalid_ticket" | "invalid_status" | "duplicate_ticket"
export type ImportIssue = { line: number; field: ImportField; code: ImportIssueCode }
export const eventKeyPattern = /^[A-Za-z0-9_.-]{1,80}$/
const fieldLimit = { name: 128, ticket: 160, email: 254, phone: 32, company: 200, position: 200, ticket_type: 120, status: 64 } satisfies Record<ImportField, number>
const emailSchema = z.email()

export function toImportTable(values: readonly (readonly string[])[]): ImportTable {
  const headerIndex = values.findIndex(row => row.some(cell => cell.trim()))
  const headers = values[headerIndex]?.map(cell => cell.trim())
  if (!headers || headers.filter(Boolean).length < 2 || headers.length > maxImportColumns) throw new Error("invalid_headers")
  const rows = values.slice(headerIndex + 1).flatMap((cells, index) => cells.some(cell => cell.trim())
    ? [{ cells: [...cells], line: index + headerIndex + 2 }]
    : [])
  if (!rows.length || rows.some(row => row.cells.slice(headers.length).some(cell => cell.trim()))) throw new Error("invalid_rows")
  if (rows.length > maxImportRows) throw new Error("too_many_rows")
  return { headers, rows }
}

const normalizedLabel = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/[\s_\-]+/g, "")

export function suggestRegistrationColumns(headers: readonly string[]): ColumnMapping {
  const normalized = headers.map(normalizedLabel)
  const suggested: ColumnMapping = {}
  for (const field of registrationImportFields) {
    const aliases = new Set(field.aliases.map(normalizedLabel))
    const columns = normalized.flatMap((header, index) => aliases.has(header) ? [index] : [])
    if (columns.length === 1 && !Object.values(suggested).includes(columns[0])) suggested[field.key] = columns[0]
  }
  return suggested
}

const confirmed = new Set(["confirmed", "paid", "valid", "approved", "success", "completed", "已确认", "已支付", "支付成功", "报名成功", "有效", "有效票", "已通过", "审核通过", "已报名", "已出票"].map(normalizedLabel))
const cancelled = new Set(["cancelled", "canceled", "refunded", "void", "已取消", "已退款", "退款成功", "已退票", "取消", "作废", "无效"].map(normalizedLabel))
const skipped = new Set(["pending", "unpaid", "waitlisted", "rejected", "refunding", "待支付", "未支付", "待审核", "审核中", "候补", "已拒绝", "审核未通过", "退款中", "退款申请中"].map(normalizedLabel))

function importStatus(raw: string): RegistrationStatus | "skip" | undefined {
  const label = normalizedLabel(raw)
  if (confirmed.has(label)) return "confirmed"
  if (cancelled.has(label)) return "cancelled"
  if (skipped.has(label)) return "skip"
}

export function prepareRegistrationImport(table: ImportTable, mapping: ColumnMapping) {
  const missing = registrationImportFields.filter(field => field.required && mapping[field.key] === undefined).map(field => field.key)
  const mapped = Object.values(mapping)
  const invalidMapping = new Set(mapped).size !== mapped.length || mapped.some(column => !Number.isInteger(column) || column < 0 || column >= table.headers.length)
  const issues: ImportIssue[] = []
  const rows: ExternalRegistrationRow[] = []
  let skipped = 0
  if (missing.length || invalidMapping) return { missing, invalidMapping, issues, rows, skipped }
  const tickets = new Map<string, number>()
  const duplicates = new Set<number>()
  for (const { cells, line } of table.rows) {
    const get = (field: ImportField) => cells[mapping[field] ?? -1]?.trim() || ""
    const issue = (field: ImportField, code: ImportIssueCode) => issues.push({ line, field, code })
    const status = mapping.status === undefined ? null : importStatus(get("status"))
    if (status === "skip") { skipped++; continue }
    const issueStart = issues.length
    const ticket = get("ticket")
    const name = get("name")
    const email = get("email").toLowerCase()
    const phone = get("phone").normalize("NFKC").replace(/[\s().-]/g, "")
    for (const { key } of registrationImportFields) if (get(key).length > fieldLimit[key]) issue(key, "too_long")
    if (!ticket) issue("ticket", "required")
    else if (/[\u0000-\u001f\u007f]/.test(ticket) || /^\d+(?:\.\d+)?e\+?\d+$/i.test(ticket)) issue("ticket", "invalid_ticket")
    else if (tickets.has(ticket)) {
      duplicates.add(tickets.get(ticket)!)
      issue("ticket", "duplicate_ticket")
    } else tickets.set(ticket, line)
    if (!name) issue("name", "required")
    if (email && !emailSchema.safeParse(email).success) issue("email", "invalid_email")
    if (get("phone") && !/^\+?\d{5,24}$/.test(phone)) issue("phone", "invalid_phone")
    if (status === undefined) issue("status", "invalid_status")
    if (issues.length !== issueStart) continue
    rows.push({ ticket, name, email: email || null, phone: phone || null, company: get("company") || null,
      position: get("position") || null, ticket_type: get("ticket_type") || null, status: status ?? null })
  }
  for (const line of duplicates) issues.push({ line, field: "ticket", code: "duplicate_ticket" })
  issues.sort((a, b) => a.line - b.line)
  return { missing, invalidMapping, issues, rows, skipped }
}
