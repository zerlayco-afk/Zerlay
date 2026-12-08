import "server-only";
import { extractText, getDocumentProxy } from "unpdf";

/* Reads the text of an uploaded PDF in memory. The file is never written to disk or the database. */

export const PDF_MAX_BYTES = 10 * 1024 * 1024;
export const PDF_MAX_PAGES = 50;
export const PDF_MAX_CHARS = 30_000;

export class PdfError extends Error {}

export async function pdfText(bytes: Uint8Array): Promise<{ text: string; pages: number; truncated: boolean }> {
  if (bytes.byteLength === 0) throw new PdfError("The file is empty.");
  if (bytes.byteLength > PDF_MAX_BYTES) throw new PdfError("PDFs can be up to 10 MB.");
  // "%PDF-" magic bytes: the file type is checked by content, not by name or the browser's MIME type.
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d)) throw new PdfError("This file isn’t a PDF.");
  let doc;
  try {
    doc = await getDocumentProxy(bytes);
  } catch {
    throw new PdfError("Couldn’t read this PDF. It may be damaged or password-protected.");
  }
  try {
    if (doc.numPages > PDF_MAX_PAGES) throw new PdfError("PDFs can have up to 50 pages. Split it and upload part of it.");
    const { text } = await extractText(doc, { mergePages: true });
    const clean = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
    if (clean.length < 20) throw new PdfError("No text found in this PDF. Scanned pages (images) can’t be read yet.");
    return { text: clean.slice(0, PDF_MAX_CHARS), pages: doc.numPages, truncated: clean.length > PDF_MAX_CHARS };
  } finally {
    await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.().catch(() => {});
  }
}
