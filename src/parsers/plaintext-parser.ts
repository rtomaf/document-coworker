/**
 * Plain text document parser.
 * Uses heuristics to detect structure: numbered sections, blank-line-separated paragraphs,
 * ALL-CAPS headings, etc.
 */

import { DocumentModel } from '../core/document-model';
import { Document, NodeType } from '../types/document';

interface DetectedSection {
  title: string;
  content: string;
  level: number;
  lineStart: number;
  lineEnd: number;
}

export class PlainTextParser {
  parse(content: string, title: string, model: DocumentModel): Document {
    const doc = model.createDocument({
      title,
      sourceFormat: 'plaintext',
    });

    const sections = this.detectSections(content);

    if (sections.length === 0) {
      // No structure detected — split by paragraphs
      const paragraphs = content.split(/\n\s*\n/).filter(p => p.trim());
      for (let i = 0; i < paragraphs.length; i++) {
        model.addNode(doc.id, doc.rootId, 'paragraph', `Paragraph ${i + 1}`, paragraphs[i].trim(), {
          level: 1,
          numbering: `${i + 1}`,
        });
      }
      return doc;
    }

    const parentStack: { nodeId: string; level: number }[] = [
      { nodeId: doc.rootId, level: 0 },
    ];

    for (const section of sections) {
      const nodeType: NodeType = section.level === 1 ? 'chapter' : section.level === 2 ? 'section' : 'subsection';

      while (parentStack.length > 1 && parentStack[parentStack.length - 1].level >= section.level) {
        parentStack.pop();
      }
      const parentId = parentStack[parentStack.length - 1].nodeId;

      const node = model.addNode(doc.id, parentId, nodeType, section.title, section.content, {
        level: section.level,
        metadata: { lineStart: section.lineStart, lineEnd: section.lineEnd },
      });

      if (node) {
        parentStack.push({ nodeId: node.id, level: section.level });
      }
    }

    return doc;
  }

  private detectSections(content: string): DetectedSection[] {
    const lines = content.split('\n');
    const sections: DetectedSection[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();

      // Pattern 1: "Chapter N: Title" or "Chapter N - Title"
      const chapterMatch = line.match(/^Chapter\s+(\d+)\s*[:.\-–—]\s*(.+)$/i);
      if (chapterMatch) {
        this.finalizeLastSection(sections, i, lines);
        sections.push({
          title: chapterMatch[2].trim(),
          content: '',
          level: 1,
          lineStart: i,
          lineEnd: i,
        });
        continue;
      }

      // Pattern 2: "N.N Title" or "N.N.N Title"
      const numberedMatch = line.match(/^(\d+(?:\.\d+)*)\s+(.+)$/);
      if (numberedMatch && !line.match(/^\d+\s+\w+\s+\w+\s+\w+/)) {
        const dots = numberedMatch[1].split('.').length;
        this.finalizeLastSection(sections, i, lines);
        sections.push({
          title: numberedMatch[2].trim(),
          content: '',
          level: Math.min(dots, 3),
          lineStart: i,
          lineEnd: i,
        });
        continue;
      }

      // Pattern 3: ALL CAPS line (likely heading) — at least 3 words
      if (line === line.toUpperCase() && line.length > 5 && line.split(/\s+/).length >= 2 && !line.match(/^\d/)) {
        this.finalizeLastSection(sections, i, lines);
        sections.push({
          title: this.toTitleCase(line),
          content: '',
          level: 1,
          lineStart: i,
          lineEnd: i,
        });
        continue;
      }

      // Accumulate content for current section
      if (sections.length > 0) {
        sections[sections.length - 1].content += line + '\n';
      }
    }

    this.finalizeLastSection(sections, lines.length, lines);
    return sections;
  }

  private finalizeLastSection(sections: DetectedSection[], currentLine: number, _lines: string[]): void {
    if (sections.length > 0) {
      const last = sections[sections.length - 1];
      last.lineEnd = currentLine - 1;
      last.content = last.content.trim();
    }
  }

  private toTitleCase(text: string): string {
    return text
      .toLowerCase()
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
}
