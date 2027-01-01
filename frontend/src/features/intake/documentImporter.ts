export type SupportedImportFormat = "txt" | "md" | "eml" | "pdf" | "docx";

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 40;
export const MAX_EXTRACTED_CHARS = 20000;

export interface ImportedDocumentResult {
  text: string;
  metadata: {
    filename: string;
    format: SupportedImportFormat;
    pageCount?: number;
    charCount: number;
    truncated: boolean;
  };
}

export function detectImportFormat(filename: string): SupportedImportFormat | null {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "txt") return "txt";
  if (ext === "md" || ext === "markdown") return "md";
  if (ext === "eml") return "eml";
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  return null;
}

function stripHtmlSafely(html: string): string {
  // Never execute scripts or inject HTML into active DOM; extract plain text only
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+\n/g, "\n")
    .trim();
}

export function parseEmlContent(raw: string): string {
  const splitIdx = raw.search(/\r?\n\r?\n/);
  if (splitIdx === -1) return raw.trim();

  const headerBlock = raw.slice(0, splitIdx);
  const bodyBlock = raw.slice(splitIdx).trim();

  const subject = headerBlock.match(/^Subject:\s*(.+)$/im)?.[1]?.trim();
  const date = headerBlock.match(/^Date:\s*(.+)$/im)?.[1]?.trim();

  // Extract plain text part if multipart, or strip HTML if HTML-only
  let body = bodyBlock;
  if (/<html|<body|<div|<p/i.test(bodyBlock)) {
    body = stripHtmlSafely(bodyBlock);
  }
  const metaLines: string[] = [];
  if (subject) metaLines.push(`Subject: ${subject}`);
  if (date) metaLines.push(`Date: ${date}`);
  return [...metaLines, ...(metaLines.length ? [""] : []), body].join("\n").trim();
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read text file."));
    reader.readAsText(file);
  });
}

async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === "function") {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error("Failed to read binary file."));
    reader.readAsArrayBuffer(file);
  });
}

export async function extractDocumentText(
  file: File,
  onProgress?: (percent: number, status: string) => void,
): Promise<ImportedDocumentResult> {
  const format = detectImportFormat(file.name);
  if (!format) {
    throw new Error(
      `Unsupported file type "${file.name}". Supported formats: TXT, PDF, DOCX, EML, Markdown.`,
    );
  }
  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error("File exceeds the 5 MB maximum size limit.");
  }

  let extracted = "";
  let pageCount: number | undefined;

  if (format === "txt" || format === "md") {
    onProgress?.(50, "Reading text file...");
    extracted = await readFileAsText(file);
  } else if (format === "eml") {
    onProgress?.(50, "Parsing EML email...");
    const raw = await readFileAsText(file);
    extracted = parseEmlContent(raw);
  } else if (format === "docx") {
    onProgress?.(30, "Extracting DOCX text...");
    const mammoth = await import("mammoth");
    const buf = await readFileAsArrayBuffer(file);
    const result = await mammoth.extractRawText({ arrayBuffer: buf });
    extracted = result.value ?? "";
  } else if (format === "pdf") {
    onProgress?.(15, "Loading PDF document...");
    const pdfjs = await import("pdfjs-dist");
    const buf = await readFileAsArrayBuffer(file);
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useWorkerFetch: false }).promise;
    pageCount = doc.numPages;
    if (doc.numPages > MAX_PDF_PAGES) {
      throw new Error(`PDF has ${doc.numPages} pages, exceeding the ${MAX_PDF_PAGES}-page limit.`);
    }
    const pageTexts: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      const strings = content.items
        .map((it) => ("str" in it && typeof it.str === "string" ? it.str : ""))
        .filter(Boolean);
      if (strings.length > 0) {
        pageTexts.push(`[Page ${p}]\n${strings.join(" ")}`);
      }
      onProgress?.(Math.round((p / doc.numPages) * 90), `Extracted page ${p} of ${doc.numPages}...`);
    }
    extracted = pageTexts.join("\n\n");
  }

  const cleaned = extracted.split("\0").join("").trim();
  if (!cleaned) {
    throw new Error("No readable text could be extracted from this file.");
  }

  const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
  const finalText = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;
  onProgress?.(100, "Extraction complete.");

  return {
    text: finalText,
    metadata: {
      filename: file.name,
      format,
      pageCount,
      charCount: finalText.length,
      truncated,
    },
  };
}
