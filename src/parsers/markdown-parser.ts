/**
 * Markdown document parser.
 * Detects headings, builds hierarchical structure, preserves source offsets.
 */

import { DocumentModel } from '../core/document-model';
import { Document, NodeType } from '../types/document';

interface ParsedHeading {
  level: number;
  title: string;
  lineStart: number;
  lineEnd: number;
  charStart: number;
  charEnd: number;
  content: string;
}

export class MarkdownParser {
  parse(content: string, title: string, model: DocumentModel): Document {
    const doc = model.createDocument({
      title,
      sourceFormat: 'markdown',
    });

    const sections = this.extractSections(content);

    if (sections.length === 0) {
      model.addNode(doc.id, doc.rootId, 'paragraph', 'Content', content, { level: 1 });
      return doc;
    }

    // Track the parent stack: each entry is [nodeId, level]
    const parentStack: { nodeId: string; level: number }[] = [
      { nodeId: doc.rootId, level: 0 },
    ];

    // Content before first heading
    const firstHeadingStart = sections[0].charStart;
    if (firstHeadingStart > 0) {
      const preamble = content.substring(0, firstHeadingStart).trim();
      if (preamble) {
        model.addNode(doc.id, doc.rootId, 'paragraph', 'Preamble', preamble, { level: 1 });
      }
    }

    const chapterCounters: number[] = [0, 0, 0, 0, 0, 0];

    for (const section of sections) {
      const nodeType = this.levelToNodeType(section.level);

      // Update numbering counters
      chapterCounters[section.level - 1]++;
      for (let i = section.level; i < 6; i++) {
        chapterCounters[i] = 0;
      }
      const numbering = chapterCounters
        .slice(0, section.level)
        .filter(n => n > 0)
        .join('.');

      // Find the correct parent
      while (parentStack.length > 1 && parentStack[parentStack.length - 1].level >= section.level) {
        parentStack.pop();
      }
      const parentId = parentStack[parentStack.length - 1].nodeId;

      const node = model.addNode(doc.id, parentId, nodeType, section.title, section.content, {
        numbering,
        level: section.level,
        metadata: {
          sourceOffset: {
            start: section.charStart,
            end: section.charEnd,
            lineStart: section.lineStart,
            lineEnd: section.lineEnd,
          },
        },
      });

      if (node) {
        parentStack.push({ nodeId: node.id, level: section.level });
      }
    }

    return doc;
  }

  private extractSections(content: string): ParsedHeading[] {
    const lines = content.split('\n');
    const sections: ParsedHeading[] = [];
    let charOffset = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);

      if (headingMatch) {
        // Finalize previous section's content and charEnd
        if (sections.length > 0) {
          const prev = sections[sections.length - 1];
          prev.lineEnd = i - 1;
          prev.charEnd = charOffset - 1;
          prev.content = prev.content.trim();
        }

        const level = headingMatch[1].length;
        const title = headingMatch[2].trim();

        sections.push({
          level,
          title,
          lineStart: i,
          lineEnd: i,
          charStart: charOffset,
          charEnd: charOffset + line.length,
          content: '',
        });
      } else if (sections.length > 0) {
        sections[sections.length - 1].content += line + '\n';
      }

      charOffset += line.length + 1; // +1 for newline
    }

    // Finalize last section
    if (sections.length > 0) {
      const last = sections[sections.length - 1];
      last.lineEnd = lines.length - 1;
      last.charEnd = content.length;
      last.content = last.content.trim();
    }

    return sections;
  }

  private levelToNodeType(level: number): NodeType {
    if (level === 1) return 'chapter';
    if (level === 2) return 'section';
    if (level === 3) return 'subsection';
    return 'block';
  }
}
