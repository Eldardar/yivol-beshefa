import bidiFactory from "bidi-js";

// טקסט עברי ב-PDFKit: fontkit הופך את סדר הגליפים בכל מילה בכתב מימין לשמאל, אבל מחבר את המילים
// משמאל לימין ומאבד רווחים בין עברית למספרים. לכן מחשבים כאן את הסדר החזותי של השורה (אלגוריתם הדו-כיווניות
// של יוניקוד, דרך bidi-js) ומציירים כל קטע בנפרד במיקום משלו. קטע = רצף בלי רווחים באותו כיוון.

const bidi = bidiFactory();

export type VisualPiece = { text: string; rtl: boolean } | { space: string };

/** הקטעים של שורה אחת בסדר חזותי משמאל לימין. טקסט של קטע מימין לשמאל נשאר בסדר הלוגי — fontkit הופך אותו בעצמו. */
export function visualPieces(text: string): VisualPiece[] {
  if (!text) return [];
  // שורה בלי אותיות עבריות (סכום, תאריך, מספר) נשארת משמאל לימין, כך ש"-74.00" לא הופך ל"74.00-"
  const embedding = bidi.getEmbeddingLevels(text, /[\u0590-\u05FF]/.test(text) ? "rtl" : "ltr");
  const order = bidi.getReorderedIndices(text, embedding) as number[];
  const pieces: VisualPiece[] = [];
  let current: { chars: string[]; rtl: boolean } | null = null;
  const flush = () => {
    if (!current) return;
    // בקטע מימין לשמאל התווים כבר בסדר חזותי; מחזירים לסדר לוגי כדי ש-fontkit יהפוך אותו נכון
    const chars = current.rtl ? [...current.chars].reverse() : current.chars;
    pieces.push({ text: chars.join(""), rtl: current.rtl });
    current = null;
  };
  for (const index of order) {
    const char = text[index]!;
    if (/\s/.test(char)) {
      flush();
      const last = pieces.at(-1);
      if (last && "space" in last) last.space += char; else pieces.push({ space: char });
      continue;
    }
    const rtl = (embedding.levels[index]! & 1) === 1;
    if (current && current.rtl !== rtl) flush();
    current ??= { chars: [], rtl };
    current.chars.push(rtl ? mirror(char) : char);
  }
  flush();
  return pieces;
}

const MIRRORS: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<" };
function mirror(char: string): string {
  return MIRRORS[char] ?? char;
}

type Measurer = { widthOfString(text: string): number; text(text: string, x: number, y: number, options?: Record<string, unknown>): unknown };

export function rtlWidth(doc: Measurer, text: string): number {
  return visualPieces(text).reduce((sum, p) => sum + doc.widthOfString("space" in p ? p.space : p.text), 0);
}

/** מצייר שורה אחת. align: "right" — הקצה הימני ב-x+width; "left" — הקצה השמאלי ב-x; "center". מקצר עם … אם אינה נכנסת. */
export function drawRtl(doc: Measurer, text: string, x: number, y: number, width: number, align: "right" | "left" | "center" = "right"): void {
  let value = text;
  while (value.length > 1 && rtlWidth(doc, value) > width) value = value.slice(0, -2) + "…";
  const total = rtlWidth(doc, value);
  let cursor = align === "right" ? x + width - total : align === "center" ? x + (width - total) / 2 : x;
  for (const piece of visualPieces(value)) {
    const content = "space" in piece ? piece.space : piece.text;
    if (!("space" in piece)) doc.text(content, cursor, y, { lineBreak: false });
    cursor += doc.widthOfString(content);
  }
}
