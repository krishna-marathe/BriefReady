export const MAX_OCR_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_OCR_DIMENSION_PX = 4096;

export interface OcrExtractionResult {
  rawOcrText: string;
  confidence: number;
  lowConfidence: boolean;
  metadata: {
    filename: string;
    width: number;
    height: number;
  };
}

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function validateOcrImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Unsupported image format. Use PNG, JPEG, or WebP screenshots.";
  }
  if (file.size === 0) {
    return "Selected image file is empty.";
  }
  if (file.size > MAX_OCR_IMAGE_BYTES) {
    return "Screenshot exceeds the 5 MB maximum size limit.";
  }
  return null;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image dimensions."));
    };
    img.src = url;
  });
}

export async function runScreenshotOcr(
  file: File,
  onProgress?: (percent: number, status: string) => void,
): Promise<OcrExtractionResult> {
  const err = validateOcrImageFile(file);
  if (err) {
    throw new Error(err);
  }

  onProgress?.(10, "Checking image dimensions...");
  const dims = await readImageDimensions(file);
  if (dims.width > MAX_OCR_DIMENSION_PX || dims.height > MAX_OCR_DIMENSION_PX) {
    throw new Error(
      `Image dimensions (${dims.width}x${dims.height}) exceed ${MAX_OCR_DIMENSION_PX}px limit.`,
    );
  }

  onProgress?.(25, "Initializing local Tesseract OCR...");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (typeof m.progress === "number") {
        onProgress?.(25 + Math.round(m.progress * 70), m.status ?? "Recognizing text...");
      }
    },
  });

  try {
    const {
      data: { text, confidence },
    } = await worker.recognize(file);
    const cleaned = (text ?? "").split("\0").join("").trim();
    if (!cleaned) {
      throw new Error("OCR did not detect readable text in this screenshot.");
    }
    onProgress?.(100, "OCR complete.");
    return {
      rawOcrText: cleaned,
      confidence: Math.round(confidence ?? 0),
      lowConfidence: (confidence ?? 0) < 75,
      metadata: {
        filename: file.name,
        width: dims.width,
        height: dims.height,
      },
    };
  } finally {
    await worker.terminate();
  }
}
