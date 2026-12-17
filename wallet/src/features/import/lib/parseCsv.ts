/**
 * A small RFC-4180-ish CSV tokenizer: handles quoted fields, commas and
 * newlines inside quotes, and escaped ("") quotes. Deliberately hand-rolled
 * rather than a dependency — bank export CSVs are simple enough that a
 * general-purpose library isn't worth the extra bundle weight.
 */
export function parseCsvText(text: string, delimiter = ','): string[][] {
  // Strip a UTF-8 BOM, which Windows-exported CSVs (and this app's own CSV
  // export) commonly lead with.
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\r') {
      // Consumed as part of a \r\n pair by the \n branch below; a lone \r
      // (old Mac line endings) falls through to the \n handling too.
      if (input[i + 1] !== '\n') {
        row.push(field)
        field = ''
        rows.push(row)
        row = []
      }
    } else if (char === '\n') {
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += char
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''))
}
