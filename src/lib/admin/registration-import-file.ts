import { toImportTable } from "./registration-import.ts"

export const importFileLimit = 5 * 1024 * 1024
export type ImportSheet = { label: string; values: string[][] }

export function decodeRegistrationCsv(bytes: ArrayBuffer) {
  const bom = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 2))
  if (bom[0] === 0xff && bom[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes)
  if (bom[0] === 0xfe && bom[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes)
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes) }
  catch { return new TextDecoder("gb18030", { fatal: true }).decode(bytes) }
}

export async function readRegistrationImportFile(file: File): Promise<ImportSheet[]> {
  if (!file.size || file.size > importFileLimit) throw new Error("file_size")
  if (/\.xlsx$/i.test(file.name)) {
    const { default: readWorkbook } = await import("read-excel-file/browser")
    const sheets = await readWorkbook(file, { parseNumber: raw => raw })
    return sheets.map(({ sheet, data }) => ({
      label: sheet,
      values: data.map(row => row.map(cell => cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? ""))),
    }))
  }
  if (!/\.csv$/i.test(file.name)) throw new Error("file_type")
  const { parse } = await import("csv-parse/browser/esm/sync")
  const values: string[][] = parse(decodeRegistrationCsv(await file.arrayBuffer()), { bom: true, relax_column_count_less: true, max_record_size: 65536 })
  return [{ label: file.name, values }]
}

export function readImportSheet(sheet: ImportSheet | undefined) {
  if (!sheet) throw new Error("invalid_rows")
  return toImportTable(sheet.values)
}
