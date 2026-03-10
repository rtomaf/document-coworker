/**
 * Core document model — in-memory representation of a structured document.
 * Provides safe node manipulation, outline generation, and serialization.
 */

import {
  Document, DocumentNode, DocumentMetadata, OutlineEntry,
  NodeType, SectionStatus, GlossaryEntry, StyleGuide, SerializedDocument,
} from '../types/document';
import { generateDocumentId, generateNodeId } from '../utils/id-generator';
import { countWords } from '../utils/token-counter';

export class DocumentModel {
  private documents: Map<string, Document> = new Map();

  createDocument(metadata: Omit<DocumentMetadata, 'createdAt' | 'updatedAt' | 'wordCount'>): Document {
    const id = generateDocumentId();
    const now = new Date().toISOString();
    const rootNode: DocumentNode = {
      id: generateNodeId('root'),
      type: 'document',
      title: metadata.title,
      content: '',
      level: 0,
      status: 'draft',
      parentId: null,
      children: [],
    };

    const doc: Document = {
      id,
      metadata: {
        ...metadata,
        createdAt: now,
        updatedAt: now,
        wordCount: 0,
      },
      nodes: new Map([[rootNode.id, rootNode]]),
      rootId: rootNode.id,
      outline: [],
      glossary: [],
    };

    this.documents.set(id, doc);
    return doc;
  }

  getDocument(id: string): Document | null {
    return this.documents.get(id) ?? null;
  }

  deleteDocument(id: string): boolean {
    return this.documents.delete(id);
  }

  listDocuments(): { id: string; title: string; wordCount: number }[] {
    return Array.from(this.documents.values()).map(d => ({
      id: d.id,
      title: d.metadata.title,
      wordCount: d.metadata.wordCount,
    }));
  }

  addNode(
    documentId: string,
    parentId: string,
    type: NodeType,
    title: string,
    content: string,
    options?: {
      numbering?: string;
      level?: number;
      insertIndex?: number;
      metadata?: Record<string, unknown>;
    }
  ): DocumentNode | null {
    const doc = this.documents.get(documentId);
    if (!doc) return null;

    const parent = doc.nodes.get(parentId);
    if (!parent) return null;

    const node: DocumentNode = {
      id: generateNodeId(type),
      type,
      title,
      content,
      level: options?.level ?? parent.level + 1,
      numbering: options?.numbering,
      status: 'draft',
      parentId,
      children: [],
      metadata: options?.metadata,
    };

    doc.nodes.set(node.id, node);

    if (options?.insertIndex !== undefined && options.insertIndex < parent.children.length) {
      parent.children.splice(options.insertIndex, 0, node.id);
    } else {
      parent.children.push(node.id);
    }

    this.updateWordCount(doc);
    this.rebuildOutline(doc);
    doc.metadata.updatedAt = new Date().toISOString();

    return node;
  }

  getNode(documentId: string, nodeId: string): DocumentNode | null {
    const doc = this.documents.get(documentId);
    return doc?.nodes.get(nodeId) ?? null;
  }

  updateNodeContent(documentId: string, nodeId: string, content: string): boolean {
    const doc = this.documents.get(documentId);
    if (!doc) return false;

    const node = doc.nodes.get(nodeId);
    if (!node) return false;

    node.content = content;
    this.updateWordCount(doc);
    doc.metadata.updatedAt = new Date().toISOString();
    return true;
  }

  updateNodeStatus(documentId: string, nodeId: string, status: SectionStatus): boolean {
    const doc = this.documents.get(documentId);
    if (!doc) return false;

    const node = doc.nodes.get(nodeId);
    if (!node) return false;

    node.status = status;
    this.rebuildOutline(doc);
    doc.metadata.updatedAt = new Date().toISOString();
    return true;
  }

  getChildren(documentId: string, nodeId: string): DocumentNode[] {
    const doc = this.documents.get(documentId);
    if (!doc) return [];

    const node = doc.nodes.get(nodeId);
    if (!node) return [];

    return node.children
      .map(id => doc.nodes.get(id))
      .filter((n): n is DocumentNode => n !== undefined);
  }

  getParent(documentId: string, nodeId: string): DocumentNode | null {
    const doc = this.documents.get(documentId);
    if (!doc) return null;

    const node = doc.nodes.get(nodeId);
    if (!node || !node.parentId) return null;

    return doc.nodes.get(node.parentId) ?? null;
  }

  getSiblings(documentId: string, nodeId: string): { previous: DocumentNode | null; next: DocumentNode | null } {
    const doc = this.documents.get(documentId);
    if (!doc) return { previous: null, next: null };

    const node = doc.nodes.get(nodeId);
    if (!node || !node.parentId) return { previous: null, next: null };

    const parent = doc.nodes.get(node.parentId);
    if (!parent) return { previous: null, next: null };

    const idx = parent.children.indexOf(nodeId);
    return {
      previous: idx > 0 ? doc.nodes.get(parent.children[idx - 1]) ?? null : null,
      next: idx < parent.children.length - 1 ? doc.nodes.get(parent.children[idx + 1]) ?? null : null,
    };
  }

  getAncestors(documentId: string, nodeId: string): DocumentNode[] {
    const doc = this.documents.get(documentId);
    if (!doc) return [];

    const ancestors: DocumentNode[] = [];
    let current = doc.nodes.get(nodeId);
    while (current?.parentId) {
      const parent = doc.nodes.get(current.parentId);
      if (parent) {
        ancestors.unshift(parent);
        current = parent;
      } else {
        break;
      }
    }
    return ancestors;
  }

  getFullSectionContent(documentId: string, nodeId: string): string {
    const doc = this.documents.get(documentId);
    if (!doc) return '';

    const node = doc.nodes.get(nodeId);
    if (!node) return '';

    return this.collectContent(doc, node);
  }

  findNodeByTitle(documentId: string, title: string): DocumentNode | null {
    const doc = this.documents.get(documentId);
    if (!doc) return null;

    const normalizedTitle = title.toLowerCase().trim();

    // Exact match first
    for (const node of doc.nodes.values()) {
      if (node.title.toLowerCase().trim() === normalizedTitle) {
        return node;
      }
    }

    // Partial match: title ends with search term (handles "1.1 Macronutrients" matching "Macronutrients")
    for (const node of doc.nodes.values()) {
      const nodeTitle = node.title.toLowerCase().trim();
      if (nodeTitle.endsWith(normalizedTitle) || nodeTitle.includes(normalizedTitle)) {
        return node;
      }
    }

    return null;
  }

  findNodeByNumbering(documentId: string, numbering: string): DocumentNode | null {
    const doc = this.documents.get(documentId);
    if (!doc) return null;

    for (const node of doc.nodes.values()) {
      if (node.numbering === numbering) {
        return node;
      }
    }
    return null;
  }

  findNodesByType(documentId: string, type: NodeType): DocumentNode[] {
    const doc = this.documents.get(documentId);
    if (!doc) return [];

    return Array.from(doc.nodes.values()).filter(n => n.type === type);
  }

  getOutline(documentId: string): OutlineEntry[] {
    const doc = this.documents.get(documentId);
    if (!doc) return [];
    return doc.outline;
  }

  setGlossary(documentId: string, glossary: GlossaryEntry[]): boolean {
    const doc = this.documents.get(documentId);
    if (!doc) return false;
    doc.glossary = glossary;
    return true;
  }

  setStyleGuide(documentId: string, styleGuide: StyleGuide): boolean {
    const doc = this.documents.get(documentId);
    if (!doc) return false;
    doc.styleGuide = styleGuide;
    return true;
  }

  serialize(documentId: string): SerializedDocument | null {
    const doc = this.documents.get(documentId);
    if (!doc) return null;

    const nodes: Record<string, DocumentNode> = {};
    for (const [key, value] of doc.nodes) {
      nodes[key] = value;
    }

    return {
      id: doc.id,
      metadata: doc.metadata,
      nodes,
      rootId: doc.rootId,
      outline: doc.outline,
      glossary: doc.glossary,
      styleGuide: doc.styleGuide,
    };
  }

  deserialize(data: SerializedDocument): Document {
    const nodes = new Map<string, DocumentNode>();
    for (const [key, value] of Object.entries(data.nodes)) {
      nodes.set(key, value);
    }

    const doc: Document = {
      id: data.id,
      metadata: data.metadata,
      nodes,
      rootId: data.rootId,
      outline: data.outline,
      glossary: data.glossary,
      styleGuide: data.styleGuide,
    };

    this.documents.set(doc.id, doc);
    return doc;
  }

  private collectContent(doc: Document, node: DocumentNode): string {
    let content = node.content;
    for (const childId of node.children) {
      const child = doc.nodes.get(childId);
      if (child) {
        const heading = '#'.repeat(child.level) + ' ';
        const prefix = child.numbering ? `${heading}${child.numbering} ${child.title}` : `${heading}${child.title}`;
        content += `\n\n${prefix}\n\n${this.collectContent(doc, child)}`;
      }
    }
    return content.trim();
  }

  private updateWordCount(doc: Document): void {
    let total = 0;
    for (const node of doc.nodes.values()) {
      total += countWords(node.content);
    }
    doc.metadata.wordCount = total;
  }

  private rebuildOutline(doc: Document): void {
    const outline: OutlineEntry[] = [];
    this.buildOutlineRecursive(doc, doc.rootId, outline);
    doc.outline = outline;
  }

  private buildOutlineRecursive(doc: Document, nodeId: string, outline: OutlineEntry[]): void {
    const node = doc.nodes.get(nodeId);
    if (!node) return;

    if (node.type !== 'paragraph' && node.type !== 'block') {
      outline.push({
        id: node.id,
        type: node.type,
        title: node.title,
        numbering: node.numbering,
        level: node.level,
        childCount: node.children.length,
        wordCount: countWords(this.collectContent(doc, node)),
        status: node.status,
      });
    }

    for (const childId of node.children) {
      this.buildOutlineRecursive(doc, childId, outline);
    }
  }
}
