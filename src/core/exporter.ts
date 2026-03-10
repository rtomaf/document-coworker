/**
 * Document exporter — supports markdown, JSON, section dumps, diff output,
 * and a DOCX-ready intermediate structure.
 */

import { DocumentModel } from './document-model';
import { RevisionStore } from './revision-store';
import { DocumentNode, Document } from '../types/document';
import { formatDiffAsText } from '../utils/diff';

export type ExportFormat = 'markdown' | 'json' | 'sections' | 'diff' | 'docx_intermediate';

export interface ExportOptions {
  format: ExportFormat;
  includeMetadata?: boolean;
  includeToc?: boolean;
  onlyApprovedSections?: boolean;
  sectionIds?: string[];
}

export interface ExportResult {
  format: ExportFormat;
  content: string;
  filename: string;
  mimeType: string;
}

export class DocumentExporter {
  private model: DocumentModel;
  private revisionStore: RevisionStore;

  constructor(model: DocumentModel, revisionStore: RevisionStore) {
    this.model = model;
    this.revisionStore = revisionStore;
  }

  export(documentId: string, options: ExportOptions): ExportResult | null {
    const doc = this.model.getDocument(documentId);
    if (!doc) return null;

    switch (options.format) {
      case 'markdown':
        return this.exportMarkdown(doc, options);
      case 'json':
        return this.exportJson(doc, options);
      case 'sections':
        return this.exportSections(doc, options);
      case 'diff':
        return this.exportDiff(doc);
      case 'docx_intermediate':
        return this.exportDocxIntermediate(doc, options);
    }
  }

  private exportMarkdown(doc: Document, options: ExportOptions): ExportResult {
    let content = '';

    if (options.includeMetadata) {
      content += `---\n`;
      content += `title: ${doc.metadata.title}\n`;
      if (doc.metadata.author) content += `author: ${doc.metadata.author}\n`;
      content += `date: ${doc.metadata.updatedAt}\n`;
      content += `word_count: ${doc.metadata.wordCount}\n`;
      content += `---\n\n`;
    }

    if (options.includeToc) {
      content += `# Table of Contents\n\n`;
      for (const entry of doc.outline) {
        if (entry.type === 'document') continue;
        const indent = '  '.repeat(entry.level - 1);
        const numbering = entry.numbering ? `${entry.numbering} ` : '';
        content += `${indent}- ${numbering}${entry.title}\n`;
      }
      content += '\n---\n\n';
    }

    const root = doc.nodes.get(doc.rootId);
    if (root) {
      content += this.renderNodeMarkdown(doc, root, options.sectionIds);
    }

    return {
      format: 'markdown',
      content: content.trim(),
      filename: `${this.sanitizeFilename(doc.metadata.title)}.md`,
      mimeType: 'text/markdown',
    };
  }

  private renderNodeMarkdown(doc: Document, node: DocumentNode, filterIds?: string[]): string {
    let content = '';

    if (node.type !== 'document') {
      if (filterIds && !filterIds.includes(node.id)) {
        // Still render children that might match
        for (const childId of node.children) {
          const child = doc.nodes.get(childId);
          if (child) content += this.renderNodeMarkdown(doc, child, filterIds);
        }
        return content;
      }

      const heading = '#'.repeat(node.level);
      const numbering = node.numbering ? `${node.numbering} ` : '';
      content += `${heading} ${numbering}${node.title}\n\n`;
      if (node.content) {
        content += `${node.content}\n\n`;
      }
    }

    for (const childId of node.children) {
      const child = doc.nodes.get(childId);
      if (child) {
        content += this.renderNodeMarkdown(doc, child, filterIds);
      }
    }

    return content;
  }

  private exportJson(doc: Document, options: ExportOptions): ExportResult {
    const serialized = this.model.serialize(doc.id);
    if (!serialized) {
      return { format: 'json', content: '{}', filename: 'error.json', mimeType: 'application/json' };
    }

    const output: Record<string, unknown> = {
      document: serialized,
    };

    if (options.includeMetadata) {
      output.revisions = this.revisionStore.getRevisionSummaries(doc.id);
    }

    return {
      format: 'json',
      content: JSON.stringify(output, null, 2),
      filename: `${this.sanitizeFilename(doc.metadata.title)}.json`,
      mimeType: 'application/json',
    };
  }

  private exportSections(doc: Document, options: ExportOptions): ExportResult {
    const sections: { id: string; title: string; numbering?: string; level: number; content: string; status: string }[] = [];

    const targetIds = options.sectionIds ? new Set(options.sectionIds) : null;

    for (const node of doc.nodes.values()) {
      if (node.type === 'document') continue;
      if (targetIds && !targetIds.has(node.id)) continue;
      if (options.onlyApprovedSections && node.status !== 'approved' && node.status !== 'merged') continue;

      sections.push({
        id: node.id,
        title: node.title,
        numbering: node.numbering,
        level: node.level,
        content: node.content,
        status: node.status,
      });
    }

    return {
      format: 'sections',
      content: JSON.stringify(sections, null, 2),
      filename: `${this.sanitizeFilename(doc.metadata.title)}_sections.json`,
      mimeType: 'application/json',
    };
  }

  private exportDiff(doc: Document): ExportResult {
    const revisions = this.revisionStore.getRevisionsForDocument(doc.id);
    let content = `# Revision Diff Report — ${doc.metadata.title}\n\n`;

    if (revisions.length === 0) {
      content += 'No revisions found.\n';
    }

    for (const rev of revisions) {
      const node = doc.nodes.get(rev.sectionId);
      const sectionTitle = node?.title ?? 'Unknown Section';
      content += `## ${sectionTitle} (${rev.operation}) [${rev.status}]\n`;
      content += `Revision: ${rev.id}\n`;
      content += `Created: ${rev.createdAt}\n`;
      if (rev.rationale) content += `Rationale: ${rev.rationale}\n`;
      content += '\n```diff\n';
      if (rev.diff) {
        content += formatDiffAsText(rev.diff);
      }
      content += '\n```\n\n';
    }

    return {
      format: 'diff',
      content,
      filename: `${this.sanitizeFilename(doc.metadata.title)}_diff.md`,
      mimeType: 'text/markdown',
    };
  }

  private exportDocxIntermediate(doc: Document, options: ExportOptions): ExportResult {
    // Create a structured intermediate format that can be consumed by a DOCX library
    const structure: DocxIntermediate = {
      metadata: doc.metadata,
      sections: [],
    };

    const root = doc.nodes.get(doc.rootId);
    if (root) {
      this.collectDocxSections(doc, root, structure.sections, options.sectionIds);
    }

    return {
      format: 'docx_intermediate',
      content: JSON.stringify(structure, null, 2),
      filename: `${this.sanitizeFilename(doc.metadata.title)}_docx.json`,
      mimeType: 'application/json',
    };
  }

  private collectDocxSections(
    doc: Document,
    node: DocumentNode,
    sections: DocxSection[],
    filterIds?: string[]
  ): void {
    if (node.type !== 'document') {
      if (!filterIds || filterIds.includes(node.id)) {
        sections.push({
          type: node.type,
          level: node.level,
          title: node.title,
          numbering: node.numbering,
          content: node.content,
          style: this.getDocxStyle(node),
        });
      }
    }

    for (const childId of node.children) {
      const child = doc.nodes.get(childId);
      if (child) {
        this.collectDocxSections(doc, child, sections, filterIds);
      }
    }
  }

  private getDocxStyle(node: DocumentNode): string {
    switch (node.type) {
      case 'chapter': return 'Heading1';
      case 'section': return 'Heading2';
      case 'subsection': return 'Heading3';
      case 'paragraph': return 'Normal';
      case 'block': return 'Normal';
      default: return 'Normal';
    }
  }

  private sanitizeFilename(name: string): string {
    return name.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').substring(0, 100);
  }
}

interface DocxIntermediate {
  metadata: import('../types/document').DocumentMetadata;
  sections: DocxSection[];
}

interface DocxSection {
  type: string;
  level: number;
  title: string;
  numbering?: string;
  content: string;
  style: string;
}
