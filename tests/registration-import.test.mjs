import assert from "node:assert/strict"
import { test } from "node:test"
import { prepareRegistrationImport, suggestRegistrationColumns, toImportTable } from "../src/lib/admin/registration-import.ts"
import { readImportSheet, readRegistrationImportFile } from "../src/lib/admin/registration-import-file.ts"

test("external attendee import normalizes common headers and preserves per-ticket identity", () => {
  const table = toImportTable([
    [" 姓名 ", "订单号", "电子票编号", "联系方式", "票种名称", "票状态", "报名邮箱"],
    ["甲", "order-1", "000101", "138 0000 0000", "普通票", "已支付", "A@example.com"],
    ["乙", "order-1", "000102", "138 0000 0000", "普通票", "已退款", ""],
    ["丙", "order-2", "000103", "", "普通票", "待支付", ""],
  ])
  const mapping = suggestRegistrationColumns(table.headers)
  assert.equal(mapping.ticket, 2)
  assert.equal(mapping.phone, undefined)
  const preview = prepareRegistrationImport(table, { ...mapping, phone: 3 })
  assert.deepEqual(preview.issues, [])
  assert.equal(preview.skipped, 1)
  assert.deepEqual(preview.rows.map(row => [row.ticket, row.phone, row.status, row.email]), [
    ["000101", "13800000000", "confirmed", "a@example.com"],
    ["000102", "13800000000", "cancelled", null],
  ])
})

test("ambiguous headers, duplicate ticket IDs and unknown statuses do not silently pass", () => {
  const table = toImportTable([
    ["姓名", "Name", "票码", "状态"],
    ["甲", "Alpha", "ticket-1", "confirmed"],
    ["乙", "Beta", "ticket-1", "cancelled"],
    ["丙", "Gamma", "ticket-3", "unknown"],
    ["丁", "Delta", "ticket-4", ""],
  ])
  const mapping = suggestRegistrationColumns(table.headers)
  assert.equal(mapping.name, undefined)
  assert.equal(prepareRegistrationImport(table, mapping).missing.includes("name"), true)
  assert.deepEqual(prepareRegistrationImport(table, { ...mapping, name: 0 }).issues.map(issue => [issue.line, issue.code]), [
    [2, "duplicate_ticket"], [3, "duplicate_ticket"], [4, "invalid_status"], [5, "invalid_status"],
  ])
})

test("absent optional values do not produce field-clearing updates on reimport", () => {
  const table = toImportTable([["姓名", "票号"], ["甲", "ticket-1"]])
  assert.deepEqual(prepareRegistrationImport(table, suggestRegistrationColumns(table.headers)).rows, [
    { ticket: "ticket-1", name: "甲", email: null, phone: null, company: null, position: null, ticket_type: null, status: null },
  ])
})

test("CSV upload accepts quoted columns, embedded newlines and a leading-zero ticket", async () => {
  const [sheet] = await readRegistrationImportFile(new File([
    '\uFEFF姓名,票号,单位\r\n"Example, A",000045,"Company\nDepartment"\r\n',
  ], "synthetic.csv"))
  const table = readImportSheet(sheet)
  const { rows, issues } = prepareRegistrationImport(table, suggestRegistrationColumns(table.headers))
  assert.deepEqual(issues, [])
  assert.equal(rows[0].ticket, "000045")
  assert.equal(rows[0].name, "Example, A")
  assert.equal(rows[0].company, "Company\nDepartment")
})
