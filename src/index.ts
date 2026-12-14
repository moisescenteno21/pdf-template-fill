import {
  PDFDocument,
  PDFFont,
  PDFPage,
  PDFTextField,
  PDFCheckBox,
  PDFDropdown,
  PDFRadioGroup,
  PDFOptionList,
  StandardFonts,
  rgb,
} from "pdf-lib";

/** Horizontal alignment of text inside a box. */
export type Align = "left" | "center" | "right";

/** The standard PDF fonts that need no font file. */
export type FontName =
  | "Helvetica"
  | "Helvetica-Bold"
  | "Helvetica-Oblique"
  | "Times-Roman"
  | "Times-Bold"
  | "Courier"
  | "Courier-Bold";

/**
 * A box on a flat (non-fillable) PDF where a value is drawn.
 * Units are PDF points (1/72 inch). `x` and `y` are the box's top-left
 * corner, measured from the page's top-left corner.
 */
export interface Box {
  /** Zero-based page index. Default 0. */
  page?: number;
  x: number;
  y: number;
  width: number;
  /** Box height. Without it, a single line of text is drawn. */
  height?: number;
  /** Largest font size to try. Default 11. */
  fontSize?: number;
  /** Smallest font size before text is cut with an ellipsis. Default 6. */
  minFontSize?: number;
  /** Line height as a multiple of the font size. Default 1.2. */
  lineHeight?: number;
  align?: Align;
  /** Wrap onto several lines. Default true when `height` is set. */
  multiline?: boolean;
  font?: FontName;
  /** Text color as [r, g, b], each 0 to 1. Default black. */
  color?: [number, number, number];
}

/** Field name to box. */
export type Layout = Record<string, Box>;

/** A value for one field. Arrays are joined with ", ". */
export type Value = string | number | boolean | null | undefined | string[];

export interface FillOptions {
  /** Boxes for drawing values onto a flat PDF. */
  layout?: Layout;
  /** Flatten form fields so the result can't be edited. Default true. */
  flatten?: boolean;
}

export interface FillReport {
  /** The finished PDF. */
  pdf: Uint8Array;
  /** Fields that received a value. */
  filled: string[];
  /** Fields in the template or layout that got no value. */
  missing: string[];
  /** Data keys that match no field and no box. */
  unused: string[];
  /** Boxes whose text was drawn smaller than their fontSize to fit. */
  shrunk: string[];
  /** Boxes whose text still didn't fit and was cut with an ellipsis. */
  truncated: string[];
}

export interface FieldInfo {
  name: string;
  type: "text" | "checkbox" | "dropdown" | "radio" | "list" | "other";
  /** Choices, for dropdowns, radio groups and lists. */
  options?: string[];
}

export interface FitResult {
  lines: string[];
  size: number;
  shrunk: boolean;
  truncated: boolean;
}

const ELLIPSIS = "...";

/** Turn a data value into display text, or null when there's nothing to show. */
export function toText(value: Value): string | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.length ? value.join(", ") : null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const s = String(value);
  return s.trim() === "" ? null : s;
}

/** Replace characters the font can't encode, so drawing never throws. */
export function sanitize(text: string, font: PDFFont): string {
  const set = new Set(font.getCharacterSet());
  let out = "";
  for (const ch of text.normalize("NFC")) {
    if (ch === "\n" || set.has(ch.codePointAt(0)!)) out += ch;
    else if (ch === "\t") out += " ";
    else if (ch === "‘" || ch === "’") out += "'";
    else if (ch === "“" || ch === "”") out += '"';
    else if (ch === "–" || ch === "—") out += "-";
    else out += "?";
  }
  return out;
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/ +/);
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      // A single word wider than the box is broken by character.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

function cut(line: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(line + ELLIPSIS, size) <= width) return line + ELLIPSIS;
  let s = line;
  while (s.length && font.widthOfTextAtSize(s + ELLIPSIS, size) > width) s = s.slice(0, -1);
  return s.trimEnd() + ELLIPSIS;
}

/**
 * Find the largest font size, from box.fontSize down to box.minFontSize,
 * at which the text fits the box. If none does, cut it with an ellipsis.
 */
export function fitText(text: string, font: PDFFont, box: Box): FitResult {
  const max = box.fontSize ?? 11;
  const min = Math.min(box.minFontSize ?? 6, max);
  const lh = box.lineHeight ?? 1.2;
  const multiline = box.multiline ?? box.height !== undefined;

  const fits = (size: number): string[] | null => {
    if (!multiline) {
      const one = text.replace(/\s*\n\s*/g, " ");
      return font.widthOfTextAtSize(one, size) <= box.width ? [one] : null;
    }
    const lines = wrap(text, font, size, box.width);
    const h = box.height ?? Infinity;
    return lines.length * size * lh <= h + 0.01 ? lines : null;
  };

  for (let size = max; size >= min - 1e-9; size = Math.round((size - 0.5) * 100) / 100) {
    const lines = fits(size);
    if (lines) return { lines, size, shrunk: size < max, truncated: false };
  }

  // Nothing fits: use the minimum size and cut what overflows.
  if (!multiline) {
    const one = text.replace(/\s*\n\s*/g, " ");
    return { lines: [cut(one, font, min, box.width)], size: min, shrunk: min < max, truncated: true };
  }
  const all = wrap(text, font, min, box.width);
  const room = Math.max(1, Math.floor(((box.height ?? min * lh) + 0.01) / (min * lh)));
  const lines = all.slice(0, room);
  lines[lines.length - 1] = cut(lines[lines.length - 1], font, min, box.width);
  return { lines, size: min, shrunk: min < max, truncated: true };
}

function draw(page: PDFPage, font: PDFFont, box: Box, fit: FitResult) {
  const { height: pageH } = page.getSize();
  const lh = box.lineHeight ?? 1.2;
  const color = box.color ? rgb(...box.color) : rgb(0, 0, 0);
  // First baseline sits one ascent below the box's top edge.
  const ascent = font.heightAtSize(fit.size, { descender: false });
  let baseline = pageH - box.y - ascent;
  for (const line of fit.lines) {
    const w = font.widthOfTextAtSize(line, fit.size);
    let x = box.x;
    if (box.align === "center") x += (box.width - w) / 2;
    else if (box.align === "right") x += box.width - w;
    page.drawText(line, { x, y: baseline, size: fit.size, font, color });
    baseline -= fit.size * lh;
  }
}

async function load(template: Uint8Array | ArrayBuffer): Promise<PDFDocument> {
  return PDFDocument.load(template, { ignoreEncryption: false });
}

/** List the fillable form fields in a PDF. */
export async function listFields(template: Uint8Array | ArrayBuffer): Promise<FieldInfo[]> {
  const doc = await load(template);
  return doc.getForm().getFields().map((f) => {
    const name = f.getName();
    if (f instanceof PDFTextField) return { name, type: "text" as const };
    if (f instanceof PDFCheckBox) return { name, type: "checkbox" as const };
    if (f instanceof PDFDropdown) return { name, type: "dropdown" as const, options: f.getOptions() };
    if (f instanceof PDFRadioGroup) return { name, type: "radio" as const, options: f.getOptions() };
    if (f instanceof PDFOptionList) return { name, type: "list" as const, options: f.getOptions() };
    return { name, type: "other" as const };
  });
}

/**
 * Fill a PDF template with data.
 *
 * - Keys that match a form field fill that field (text, checkbox, dropdown, radio, list).
 * - Keys that match a layout box are drawn into the box, shrunk or wrapped to fit.
 * - With `flatten` (default), form fields are baked into the page.
 */
export async function fillPdf(
  template: Uint8Array | ArrayBuffer,
  data: Record<string, Value>,
  options: FillOptions = {},
): Promise<FillReport> {
  const doc = await load(template);
  const form = doc.getForm();
  const layout = options.layout ?? {};
  const flatten = options.flatten ?? true;

  const filled: string[] = [];
  const missing: string[] = [];
  const shrunk: string[] = [];
  const truncated: string[] = [];
  const used = new Set<string>();

  const helv = await doc.embedFont(StandardFonts.Helvetica);

  for (const field of form.getFields()) {
    const name = field.getName();
    const value = data[name];
    const text = toText(value);
    if (text === null && value !== false) {
      missing.push(name);
      continue;
    }
    used.add(name);
    if (field instanceof PDFTextField) {
      field.setText(sanitize(text ?? "", helv));
    } else if (field instanceof PDFCheckBox) {
      const on = value === true || /^(true|yes|y|1|x|on|checked)$/i.test(String(value));
      on ? field.check() : field.uncheck();
    } else if (field instanceof PDFDropdown) {
      field.select(text ?? "");
    } else if (field instanceof PDFRadioGroup) {
      field.select(text ?? "");
    } else if (field instanceof PDFOptionList) {
      field.select(Array.isArray(value) ? value : [text ?? ""]);
    } else {
      used.delete(name);
      missing.push(name);
      continue;
    }
    filled.push(name);
  }

  if (form.getFields().length) {
    form.updateFieldAppearances(helv);
    if (flatten) form.flatten();
  }

  const fonts = new Map<FontName, PDFFont>();
  const pages = doc.getPages();
  for (const [name, box] of Object.entries(layout)) {
    const text = toText(data[name]);
    if (text === null) {
      if (!used.has(name)) missing.push(name);
      continue;
    }
    const page = pages[box.page ?? 0];
    if (!page) throw new Error(`Box "${name}" is on page ${box.page}, but the PDF has ${pages.length} page(s).`);
    const fontName = box.font ?? "Helvetica";
    let font = fonts.get(fontName);
    if (!font) {
      font = await doc.embedFont(fontName as StandardFonts);
      fonts.set(fontName, font);
    }
    const fit = fitText(sanitize(text, font), font, box);
    draw(page, font, box, fit);
    used.add(name);
    filled.push(name);
    if (fit.shrunk) shrunk.push(name);
    if (fit.truncated) truncated.push(name);
  }

  const unused = Object.keys(data).filter((k) => !used.has(k) && toText(data[k]) !== null);
  const pdf = await doc.save();
  return { pdf, filled, missing, unused, shrunk, truncated };
}
