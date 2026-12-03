/** 抽取 PDF 文字层时保留每个非空段落的物理页码，供引用旁的原文阅读器显示。 */
import { readFile } from 'node:fs/promises'
import { MAX_IMPORT_BYTES, readDocumentText } from './import.js'

let library
async function loadLibrary() {
  const { PDFiumLibrary } = await import('./vendor/pdfium/index.esm.js')
  const wasmBinary = await readFile(new URL('./vendor/pdfium/pdfium.wasm', import.meta.url))
  return PDFiumLibrary.init({ wasmBinary })
}

export async function extractDocument(buffer, name) {
  if (!/\.pdf$/i.test(name)) return readDocumentText(buffer, name)
  if (!buffer.length || buffer.length > MAX_IMPORT_BYTES) throw Object.assign(new Error('PDF 为空或超过 15 MB'), { statusCode: 400 })
  library ??= loadLibrary().catch(error => { library = null; throw error })
  const pdfium = await library
  let pdf
  try {
    pdf = await pdfium.loadDocument(buffer)
    const lines = [], pages = []
    let pageNumber = 0
    for (const page of pdf.pages()) {
      pageNumber++
      try {
        for (const line of page.getText().split(/\r\n|[\r\n]/).map(s => s.trim()).filter(Boolean)) {
          lines.push(line)
          pages.push(pageNumber)
        }
      } finally { page.close() }
    }
    if (!lines.length) throw new Error('没有可读取的文字层，请提供带文字层的 PDF')
    return { text: lines.join('\n'), pages, format: 'pdf' }
  } catch (error) {
    throw Object.assign(new Error('无法读取 PDF：' + error.message), { statusCode: 400 })
  } finally { pdf?.destroy() }
}
