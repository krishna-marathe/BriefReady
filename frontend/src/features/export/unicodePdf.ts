import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface UnicodePdfResult {
  blob: Blob;
  hasUnsupportedScripts: boolean;
  warning?: string;
}

const NON_WINANSI_RE = /[^\x20-\x7E\xA0-\xFF]/;

export async function buildUnicodePdf(params: {
  title: string;
  bodyText: string;
  fontBytes?: Uint8Array;
}): Promise<UnicodePdfResult> {
  const { title, bodyText, fontBytes } = params;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(title);

  let font;
  let hasUnsupportedScripts = false;
  let warning: string | undefined;

  if (fontBytes) {
    const fontkit = (await import("@pdf-lib/fontkit")).default;
    pdfDoc.registerFontkit(fontkit);
    font = await pdfDoc.embedFont(fontBytes);
  } else {
    font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    if (NON_WINANSI_RE.test(bodyText) || NON_WINANSI_RE.test(title)) {
      hasUnsupportedScripts = true;
      warning =
        "Devanagari or non-Latin Unicode characters were detected. Standard PDF fonts cannot render these scripts directly—use Browser Print-to-PDF or Markdown/Plain Text export for lossless Unicode preservation.";
    }
  }

  const safeLine = (s: string) =>
    fontBytes
      ? s
      : s
          .replace(/₹/g, "Rs. ")
          .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");

  const rawLines = [title, "=".repeat(Math.min(60, title.length)), "", ...bodyText.split(/\r?\n/)];
  const wrapped: string[] = [];
  for (const line of rawLines) {
    const clean = safeLine(line);
    if (clean.length <= 88) {
      wrapped.push(clean);
    } else {
      for (let i = 0; i < clean.length; i += 88) {
        wrapped.push(clean.slice(i, i + 88));
      }
    }
  }

  const linesPerPage = 48;
  for (let start = 0; start < wrapped.length; start += linesPerPage) {
    const page = pdfDoc.addPage([612, 792]);
    const chunk = wrapped.slice(start, start + linesPerPage);
    let y = 750;
    for (const text of chunk) {
      page.drawText(text, {
        x: 48,
        y,
        size: 10,
        font,
        color: rgb(0.1, 0.14, 0.2),
      });
      y -= 14;
    }
  }

  const bytes = await pdfDoc.save();
  return {
    blob: new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
    hasUnsupportedScripts,
    warning,
  };
}
