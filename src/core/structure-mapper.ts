/**
 * Structure mapper — builds and queries hierarchical document outlines.
 * Creates human-readable and machine-readable indexes.
 */

import { DocumentModel } from './document-model';
import { Document, DocumentNode, OutlineEntry, NodeType } from '../types/document';

export interface StructureMap {
  documentId: string;
  title: string;
  totalSections: number;
  totalWords: number;
  maxDepth: number;
  chapters: ChapterSummary[];
  flatIndex: FlatIndexEntry[];
}

export interface ChapterSummary {
  id: string;
  numbering?: string;
  title: string;
  wordCount: number;
  sectionCount: number;
  status: string;
}

export interface FlatIndexEntry {
  id: string;
  path: string;      // e.g., "1.2.3"
  title: string;
  fullPath: string;   // e.g., "Chapter 1 > Section 2 > Subsection 3"
  type: NodeType;
  level: number;
  wordCount: number;
  status: string;
}

export class StructureMapper {
  private model: DocumentModel;

  constructor(model: DocumentModel) {
    this.model = model;
  }

  buildStructureMap(documentId: string): StructureMap | null {
    const doc = this.model.getDocument(documentId);
    if (!doc) return null;

    const outline = this.model.getOutline(documentId);
    const chapters = outline
      .filter(e => e.type === 'chapter')
      .map(ch => this.buildChapterSummary(doc, ch));

    const flatIndex = this.buildFlatIndex(doc);
    const maxDepth = flatIndex.reduce((max, e) => Math.max(max, e.level), 0);

    return {
      documentId,
      title: doc.metadata.title,
      totalSections: outline.filter(e => e.type !== 'document').length,
      totalWords: doc.metadata.wordCount,
      maxDepth,
      chapters,
      flatIndex,
    };
  }

  getHumanReadableOutline(documentId: string): string {
    const map = this.buildStructureMap(documentId);
    if (!map) return 'Document not found.';

    let output = `# ${map.title}\n`;
    output += `Total words: ${map.totalWords} | Sections: ${map.totalSections}\n\n`;

    for (const entry of map.flatIndex) {
      if (entry.type === 'document') continue;
      const indent = '  '.repeat(entry.level - 1);
      const statusBadge = entry.status !== 'draft' ? ` [${entry.status}]` : '';
      output += `${indent}${entry.path} ${entry.title} (${entry.wordCount} words)${statusBadge}\n`;
    }

    return output;
  }

  findSectionByPath(documentId: string, path: string): FlatIndexEntry | null {
    const map = this.buildStructureMap(documentId);
    if (!map) return null;
    return map.flatIndex.find(e => e.path === path) ?? null;
  }

  getSectionsAtLevel(documentId: string, level: number): FlatIndexEntry[] {
    const map = this.buildStructureMap(documentId);
    if (!map) return [];
    return map.flatIndex.filter(e => e.level === level);
  }

  private buildChapterSummary(doc: Document, entry: OutlineEntry): ChapterSummary {
    const node = doc.nodes.get(entry.id);
    const sectionCount = node ? this.countDescendants(doc, node) : 0;

    return {
      id: entry.id,
      numbering: entry.numbering,
      title: entry.title,
      wordCount: entry.wordCount,
      sectionCount,
      status: entry.status,
    };
  }

  private countDescendants(doc: Document, node: DocumentNode): number {
    let count = 0;
    for (const childId of node.children) {
      count++;
      const child = doc.nodes.get(childId);
      if (child) {
        count += this.countDescendants(doc, child);
      }
    }
    return count;
  }

  private buildFlatIndex(doc: Document): FlatIndexEntry[] {
    const entries: FlatIndexEntry[] = [];
    const root = doc.nodes.get(doc.rootId);
    if (!root) return entries;

    this.indexRecursive(doc, root, [], '', entries);
    return entries;
  }

  private indexRecursive(
    doc: Document,
    node: DocumentNode,
    pathParts: string[],
    parentFullPath: string,
    entries: FlatIndexEntry[]
  ): void {
    const currentPath = node.numbering || (pathParts.length > 0 ? pathParts.join('.') : '0');
    const fullPath = parentFullPath ? `${parentFullPath} > ${node.title}` : node.title;

    if (node.type !== 'paragraph' && node.type !== 'block') {
      entries.push({
        id: node.id,
        path: currentPath,
        title: node.title,
        fullPath,
        type: node.type,
        level: node.level,
        wordCount: this.getNodeWordCount(doc, node),
        status: node.status,
      });
    }

    let childIndex = 0;
    for (const childId of node.children) {
      childIndex++;
      const child = doc.nodes.get(childId);
      if (child) {
        const childPathParts = [...pathParts, String(childIndex)];
        this.indexRecursive(doc, child, childPathParts, fullPath, entries);
      }
    }
  }

  private getNodeWordCount(doc: Document, node: DocumentNode): number {
    let count = node.content.split(/\s+/).filter(w => w.length > 0).length;
    for (const childId of node.children) {
      const child = doc.nodes.get(childId);
      if (child) {
        count += this.getNodeWordCount(doc, child);
      }
    }
    return count;
  }
}
