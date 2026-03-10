/**
 * PDF text parser.
 * Accepts pre-extracted text from a PDF file (actual PDF binary parsing
 * should be handled externally via pdf-parse, pdfjs-dist, or similar).
 * This parser processes the extracted text into the document model.
 */

import { DocumentModel } from '../core/document-model';
import { Document } from '../types/document';
import { PlainTextParser } from './plaintext-parser';

export class PdfParser {
  private plainTextParser = new PlainTextParser();

  /**
   * Parse pre-extracted PDF text.
   * PDFs typically extract as plain text, so we use heuristic detection.
   */
  parse(extractedText: string, title: string, model: DocumentModel): Document {
    // Clean common PDF extraction artifacts
    const cleaned = this.cleanPdfText(extractedText);

    const doc = this.plainTextParser.parse(cleaned, title, model);
    const stored = model.getDocument(doc.id);
    if (stored) {
      stored.metadata.sourceFormat = 'pdf';
    }
    return doc;
  }

  private cleanPdfText(text: string): string {
    return text
      // Remove page numbers on their own line
      .replace(/^\s*\d+\s*$/gm, '')
      // Remove excessive blank lines
      .replace(/\n{4,}/g, '\n\n\n')
      // Fix broken words from line wrapping
      .replace(/(\w)-\n(\w)/g, '$1$2')
      // Normalize whitespace
      .replace(/[ \t]+/g, ' ')
      .trim();
  }
}
