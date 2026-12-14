// Minimal .xlsx writer: enough SpreadsheetML for flat report tables (RTL sheets, bold header/footer,
// money and date formats), packed into an uncompressed zip so it needs no dependency.

// amount: accounting style, negatives in parentheses and zero as a dash; percent: a fraction (0.25 = 25%)
export type XlsxCell = string | number | null | undefined | { money: number } | { date: string } | { amount: number } | { percent: number };
// highlightHeader paints the header row yellow (it is always bold);
// title lines are bold rows above the header (a report heading); the frozen pane sits under the header.
// boxed gives every cell of the table (header to footer, blanks included) a thin black border and wrapped text
export type XlsxSheet = {
  name: string;
  title?: string[];
  header: string[];
  rows: XlsxCell[][];
  footer?: XlsxCell[];
  boldRows?: number[];
  highlightHeader?: boolean;
  boxed?: boolean;
};

const STYLE = { plain: 0, bold: 1, money: 2, moneyBold: 3, date: 4, highlight: 5, amount: 6, amountBold: 7, percent: 8, percentBold: 9 } as const;
// Each style above has a boxed twin at style + BOXED
const BASE_XFS: Array<{ numFmtId: number; fontId: number; fillId: number }> = [
  { numFmtId: 0, fontId: 0, fillId: 0 },
  { numFmtId: 0, fontId: 1, fillId: 0 },
  { numFmtId: 164, fontId: 0, fillId: 0 },
  { numFmtId: 164, fontId: 1, fillId: 0 },
  { numFmtId: 165, fontId: 0, fillId: 0 },
  { numFmtId: 0, fontId: 1, fillId: 2 },
  { numFmtId: 166, fontId: 0, fillId: 0 },
  { numFmtId: 166, fontId: 1, fillId: 0 },
  { numFmtId: 167, fontId: 0, fillId: 0 },
  { numFmtId: 167, fontId: 1, fillId: 0 }
];
const BOXED = BASE_XFS.length;

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

function excelDateSerial(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

// Empty cells are skipped, unless boxed: they still need a styled cell to carry the border.
function cellXml(cell: XlsxCell, ref: string, bold: boolean, highlight = false, boxed = false): string {
  const textStyle = highlight ? STYLE.highlight : bold ? STYLE.bold : STYLE.plain;
  let style: number = textStyle;
  let type = "";
  let value = "";
  if (cell == null || cell === "" || (typeof cell === "number" && !Number.isFinite(cell))) {
    if (!boxed && !highlight) return "";
  } else if (typeof cell === "number") {
    value = `<v>${cell}</v>`;
  } else if (typeof cell === "string") {
    type = ` t="inlineStr"`;
    value = `<is><t xml:space="preserve">${escapeXml(cell)}</t></is>`;
  } else if ("money" in cell) {
    style = bold ? STYLE.moneyBold : STYLE.money;
    value = `<v>${cell.money}</v>`;
  } else if ("amount" in cell) {
    style = bold ? STYLE.amountBold : STYLE.amount;
    value = `<v>${cell.amount}</v>`;
  } else if ("percent" in cell) {
    style = bold ? STYLE.percentBold : STYLE.percent;
    value = `<v>${cell.percent}</v>`;
  } else {
    style = STYLE.date;
    value = `<v>${excelDateSerial(cell.date)}</v>`;
  }
  if (boxed) style += BOXED;
  const styleAttr = style ? ` s="${style}"` : "";
  return value ? `<c r="${ref}"${type}${styleAttr}>${value}</c>` : `<c r="${ref}"${styleAttr}/>`;
}

function displayLength(cell: XlsxCell): number {
  if (cell == null) return 0;
  if (typeof cell === "string") return cell.length;
  if (typeof cell === "number") return String(cell).length;
  if ("money" in cell) return String(Math.round(cell.money)).length + 5;
  if ("amount" in cell) return String(Math.round(Math.abs(cell.amount))).length + 6;
  if ("percent" in cell) return 7;
  return 10;
}

function sheetXml(sheet: XlsxSheet): string {
  const titleRows = (sheet.title ?? []).map(line => ({ cells: [line] as XlsxCell[], bold: true, title: true }));
  const allRows: Array<{ cells: XlsxCell[]; bold: boolean; highlight?: boolean; title?: boolean }> = [
    ...titleRows,
    { cells: sheet.header, bold: true, highlight: sheet.highlightHeader },
    ...sheet.rows.map((cells, i) => ({ cells, bold: sheet.boldRows?.includes(i) ?? false })),
    ...(sheet.footer ? [{ cells: sheet.footer, bold: true }] : [])
  ];
  const columnCount = Math.max(...allRows.map(r => r.cells.length));
  const widths = Array.from({ length: columnCount }, (_, c) => Math.min(50, Math.max(8, ...allRows.filter(r => !r.title).map(r => displayLength(r.cells[c]) + 2))));
  const cols = widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("");
  const rows = allRows
    .map((row, r) => {
      const cells = sheet.boxed && !row.title ? Array.from({ length: columnCount }, (_, c) => row.cells[c]) : row.cells;
      return `<row r="${r + 1}">${cells.map((cell, c) => cellXml(cell, `${columnName(c)}${r + 1}`, row.bold, row.highlight, sheet.boxed && !row.title)).join("")}</row>`;
    })
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="${titleRows.length + 1}" topLeftCell="A${titleRows.length + 2}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    (cols ? `<cols>${cols}</cols>` : "") +
    `<sheetData>${rows}</sheetData></worksheet>`
  );
}

// Excel rejects sheet names over 31 chars, with []:*?/\ characters, or duplicated.
function sheetNames(sheets: XlsxSheet[]): string[] {
  const used = new Set<string>();
  return sheets.map((sheet, i) => {
    const base = sheet.name.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || `Sheet${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

function xfXml({ numFmtId, fontId, fillId }: (typeof BASE_XFS)[number], boxed: boolean): string {
  const apply = (numFmtId ? ` applyNumberFormat="1"` : "") + (fontId ? ` applyFont="1"` : "") + (fillId ? ` applyFill="1"` : "");
  const attrs = `numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${boxed ? 1 : 0}" xfId="0"${apply}`;
  return boxed ? `<xf ${attrs} applyBorder="1" applyAlignment="1"><alignment wrapText="1"/></xf>` : `<xf ${attrs}/>`;
}

const STYLES_XML =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
  `<numFmts count="4"><numFmt numFmtId="164" formatCode="&quot;₪&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/>` +
  `<numFmt numFmtId="166" formatCode="#,##0;(#,##0);&quot;-&quot;"/><numFmt numFmtId="167" formatCode="0.0%;(0.0%);&quot;-&quot;"/></numFmts>` +
  `<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>` +
  `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill></fills>` +
  `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>` +
  `<border>${["left", "right", "top", "bottom"].map(side => `<${side} style="thin"><color rgb="FF000000"/></${side}>`).join("")}<diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="${BASE_XFS.length * 2}">${[false, true].map(boxed => BASE_XFS.map(xf => xfXml(xf, boxed)).join("")).join("")}` +
  `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function buildXlsx(sheets: XlsxSheet[]): Uint8Array {
  const names = sheetNames(sheets);
  const files: Array<[string, string]> = [
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
        `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
        sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
        `</Types>`
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<bookViews><workbookView/></bookViews>` +
        `<sheets>${names.map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
        `</workbook>`
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
        `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
        `</Relationships>`
    ],
    ["xl/styles.xml", STYLES_XML],
    ...sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)])
  ];
  return zipStored(files.map(([name, content]) => ({ name, data: new TextEncoder().encode(content) })));
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStored(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  // Fixed DOS timestamp (1980-01-01): keeps output deterministic; Excel ignores it.
  const dosTime = 0;
  const dosDate = (0 << 9) | (1 << 5) | 1;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, entry.data);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, 0, true);
    header.setUint16(12, dosTime, true);
    header.setUint16(14, dosDate, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, entry.data.length, true);
    header.setUint32(24, entry.data.length, true);
    header.setUint16(28, name.length, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), name);

    offset += 30 + name.length + entry.data.length;
  }

  const centralSize = central.reduce((sum, c) => sum + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const parts = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}
