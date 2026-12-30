export type ExportColumn<T> = { header: string; width: number; value: (row: T) => string | number | null }

type Export<T> = { sheet: string; fileName: string; columns: readonly ExportColumn<T>[]; rows: readonly T[] }

const fileStamp = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export async function exportWorkbook<T>({ sheet: sheetName, fileName, columns, rows }: Export<T>) {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sheetName)
  sheet.columns = columns.map(({ header, width }) => ({ header, width }))
  sheet.getRow(1).font = { bold: true }
  for (const row of rows) sheet.addRow(columns.map((c) => c.value(row)))

  const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()]))
  const a = document.createElement('a')
  a.href = url
  a.download = `${fileName.replace(/[\\/:*?"<>|]+/g, '-')}-${fileStamp()}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
