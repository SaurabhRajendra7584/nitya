// A deliberately tiny PDF writer: text and rectangles on A4 pages using the
// built-in Helvetica fonts, so a report can be produced with no dependency.
// Built-in fonts only cover Latin-1, so anything else is drawn as "?".

export const PAGE_WIDTH = 595
export const PAGE_HEIGHT = 842

// Helvetica advance widths (1/1000 em) for ASCII 32..126, used for right-alignment.
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]

export function textWidth(text: string, size: number): number {
  let units = 0
  for (const char of sanitize(text)) {
    const code = char.charCodeAt(0)
    units += code >= 32 && code <= 126 ? WIDTHS[code - 32] : 556
  }
  return (units * size) / 1000
}

function sanitize(text: string): string {
  let out = ''
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63
    out += (code >= 32 && code <= 126) || (code >= 160 && code <= 255) ? char : '?'
  }
  return out
}

function escapeText(text: string): string {
  return sanitize(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function fixed(value: number): string {
  return value.toFixed(2)
}

export interface TextOptions {
  size?: number
  bold?: boolean
  align?: 'left' | 'right'
  /** 0 (black) to 1 (white). */
  gray?: number
}

export class PdfDocument {
  private pages: string[][] = []

  addPage(): void {
    this.pages.push([])
  }

  private get current(): string[] {
    if (this.pages.length === 0) this.addPage()
    return this.pages[this.pages.length - 1]
  }

  /** (x, y) is the baseline's left end — or right end when right-aligned — with y measured up from the page bottom. */
  text(x: number, y: number, value: string, options: TextOptions = {}): void {
    const size = options.size ?? 10
    const left = options.align === 'right' ? x - textWidth(value, size) : x
    const gray = options.gray ?? 0
    this.current.push(
      `BT ${fixed(gray)} g /${options.bold ? 'F2' : 'F1'} ${size} Tf ${fixed(left)} ${fixed(y)} Td (${escapeText(value)}) Tj ET`,
    )
  }

  rect(x: number, y: number, width: number, height: number, gray: number): void {
    this.current.push(`${fixed(gray)} g ${fixed(x)} ${fixed(y)} ${fixed(width)} ${fixed(height)} re f`)
  }

  toBytes(): Uint8Array {
    if (this.pages.length === 0) this.addPage()

    const objects: string[] = []
    const pageIds = this.pages.map((_, index) => 5 + index * 2)

    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
    objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${this.pages.length} >>`
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
    objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'

    this.pages.forEach((operators, index) => {
      const pageId = 5 + index * 2
      const content = operators.join('\n')
      objects[pageId] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`
      objects[pageId + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
    })

    // Every character is Latin-1, so string length is byte length and the
    // cross-reference offsets can be computed on the string directly.
    let body = '%PDF-1.4\n'
    const offsets: number[] = []
    for (let id = 1; id < objects.length; id += 1) {
      offsets[id] = body.length
      body += `${id} 0 obj\n${objects[id]}\nendobj\n`
    }

    const xrefStart = body.length
    body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
    for (let id = 1; id < objects.length; id += 1) {
      body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
    }
    body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

    const bytes = new Uint8Array(body.length)
    for (let i = 0; i < body.length; i += 1) bytes[i] = body.charCodeAt(i) & 0xff
    return bytes
  }
}
