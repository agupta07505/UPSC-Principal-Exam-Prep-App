import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedDocument {
  fileName: string;
  text: string;
  pageCount: number;
  charCount: number;
}

export async function extractTextFromFile(
  file: File,
  onProgress?: (page: number, total: number) => void
): Promise<ParsedDocument> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.pdf')) {
    const buffer = await file.arrayBuffer();
    const pdf = await getDocument({ data: buffer }).promise;
    const parts: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      onProgress?.(pageNum, pdf.numPages);
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean);
      parts.push(`[Page ${pageNum}]\n${strings.join(' ')}`);
    }

    const text = parts.join('\n\n').trim();
    return {
      fileName: file.name,
      text,
      pageCount: pdf.numPages,
      charCount: text.length,
    };
  }

  // Plain text / Markdown / JSON / CSV
  const text = (await file.text()).trim();
  return {
    fileName: file.name,
    text,
    pageCount: 1,
    charCount: text.length,
  };
}

export function chunkReferenceText(text: string, chunksCount: number): string[] {
  const cleaned = text.trim();
  if (chunksCount <= 1 || cleaned.length < 4000) {
    return [cleaned];
  }
  const approxChunkSize = Math.ceil(cleaned.length / chunksCount);
  const overlap = Math.min(800, Math.floor(approxChunkSize * 0.12));
  const chunks: string[] = [];

  let start = 0;
  for (let i = 0; i < chunksCount; i++) {
    const end = i === chunksCount - 1 ? cleaned.length : Math.min(cleaned.length, start + approxChunkSize);
    chunks.push(cleaned.slice(Math.max(0, start - (i > 0 ? overlap : 0)), end));
    start = end;
    if (start >= cleaned.length) break;
  }
  return chunks;
}
