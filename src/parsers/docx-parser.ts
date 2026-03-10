/**
 * DOCX text parser.
 * Accepts pre-extracted text from a DOCX file (the actual DOCX binary parsing
 * should be handled externally via mammoth, docx4js, or similar).
 * This parser processes the extracted text into the document model.
 */

import { DocumentModel } from '../core/document-model';
import { Document } from '../types/document';
import { MarkdownParser } from './markdown-parser';
import { PlainTextParser } from './plaintext-parser';

export class DocxParser {
  private markdownParser = new MarkdownParser();
  private plainTextParser = new PlainTextParser();

  /**
   * Parse pre-extracted DOCX text.
   * If the text contains markdown-style headings (from mammoth HTML-to-MD conversion),
   * use the markdown parser. Otherwise, fall back to plain text heuristics.
   */
  parse(extractedText: string, title: string, model: DocumentModel): Document {
    const hasMarkdownHeadings = /^#{1,6}\s+.+$/m.test(extractedText);

    if (hasMarkdownHeadings) {
      const doc = this.markdownParser.parse(extractedText, title, model);
      // Override source format
      const stored = model.getDocument(doc.id);
      if (stored) {
        stored.metadata.sourceFormat = 'docx';
      }
      return doc;
    }

    const doc = this.plainTextParser.parse(extractedText, title, model);
    const stored = model.getDocument(doc.id);
    if (stored) {
      stored.metadata.sourceFormat = 'docx';
    }
    return doc;
  }
}
