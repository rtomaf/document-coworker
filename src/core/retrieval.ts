/**
 * Retrieval and indexing layer.
 * Supports lookup by chapter number, section title, neighboring context,
 * and a pluggable semantic retrieval interface.
 */

import { DocumentModel } from './document-model';
import { DocumentChunker } from './chunker';
import { Chunk } from '../types/chunk';
import { DocumentNode } from '../types/document';

export interface SemanticProvider {
  embed(text: string): Promise<number[]>;
  search(query: string, topK: number): Promise<{ id: string; score: number }[]>;
  index(id: string, text: string, metadata: Record<string, unknown>): Promise<void>;
  clear(): Promise<void>;
}

/**
 * In-memory semantic provider using basic TF-IDF-like similarity.
 * Replace with a real embedding provider (OpenAI, Cohere, etc.) in production.
 */
export class InMemorySemanticProvider implements SemanticProvider {
  private documents: Map<string, { text: string; terms: Map<string, number>; metadata: Record<string, unknown> }> = new Map();

  async embed(text: string): Promise<number[]> {
    // Simple bag-of-words placeholder
    const terms = this.tokenize(text);
    return Array.from(terms.values());
  }

  async search(query: string, topK: number): Promise<{ id: string; score: number }[]> {
    const queryTerms = this.tokenize(query);
    const scores: { id: string; score: number }[] = [];

    for (const [id, doc] of this.documents) {
      let score = 0;
      for (const [term, weight] of queryTerms) {
        if (doc.terms.has(term)) {
          score += weight * (doc.terms.get(term) ?? 0);
        }
      }
      if (score > 0) {
        scores.push({ id, score });
      }
    }

    scores.sort((a, b) => b.score - a.score);
    return scores.slice(0, topK);
  }

  async index(id: string, text: string, metadata: Record<string, unknown>): Promise<void> {
    this.documents.set(id, { text, terms: this.tokenize(text), metadata });
  }

  async clear(): Promise<void> {
    this.documents.clear();
  }

  private tokenize(text: string): Map<string, number> {
    const words = text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(w => w.length > 2);
    const terms = new Map<string, number>();
    for (const word of words) {
      terms.set(word, (terms.get(word) ?? 0) + 1);
    }
    // Normalize
    const max = Math.max(...terms.values(), 1);
    for (const [term, count] of terms) {
      terms.set(term, count / max);
    }
    return terms;
  }
}

export class RetrievalEngine {
  private model: DocumentModel;
  private chunker: DocumentChunker;
  private semanticProvider: SemanticProvider;
  private chunkIndex: Map<string, Chunk[]> = new Map(); // documentId -> chunks

  constructor(model: DocumentModel, semanticProvider?: SemanticProvider) {
    this.model = model;
    this.chunker = new DocumentChunker(model);
    this.semanticProvider = semanticProvider ?? new InMemorySemanticProvider();
  }

  async indexDocument(documentId: string): Promise<number> {
    const chunks = this.chunker.chunkDocument(documentId);
    this.chunkIndex.set(documentId, chunks);

    await this.semanticProvider.clear();
    for (const chunk of chunks) {
      await this.semanticProvider.index(chunk.id, chunk.content, {
        sectionId: chunk.sectionId,
        sectionTitle: chunk.sectionTitle,
        documentId: chunk.documentId,
      });
    }

    return chunks.length;
  }

  getByChapterNumber(documentId: string, chapterNumber: number): DocumentNode | null {
    const numbering = String(chapterNumber);
    return this.model.findNodeByNumbering(documentId, numbering);
  }

  getBySectionTitle(documentId: string, title: string): DocumentNode | null {
    return this.model.findNodeByTitle(documentId, title);
  }

  getBySectionId(documentId: string, sectionId: string): DocumentNode | null {
    return this.model.getNode(documentId, sectionId);
  }

  getNeighboringContext(documentId: string, sectionId: string): {
    ancestors: DocumentNode[];
    previous: DocumentNode | null;
    next: DocumentNode | null;
    children: DocumentNode[];
  } {
    return {
      ancestors: this.model.getAncestors(documentId, sectionId),
      ...this.model.getSiblings(documentId, sectionId),
      children: this.model.getChildren(documentId, sectionId),
    };
  }

  getMinimalContext(documentId: string, sectionId: string): string {
    const node = this.model.getNode(documentId, sectionId);
    if (!node) return '';

    const doc = this.model.getDocument(documentId);
    if (!doc) return '';

    let context = `Document: ${doc.metadata.title}\n`;

    // Add ancestor path
    const ancestors = this.model.getAncestors(documentId, sectionId);
    if (ancestors.length > 0) {
      const path = ancestors.map(a => a.title).join(' > ');
      context += `Location: ${path} > ${node.title}\n`;
    }

    // Add sibling context (titles only)
    const { previous, next } = this.model.getSiblings(documentId, sectionId);
    if (previous) {
      context += `Previous section: ${previous.title}\n`;
    }
    if (next) {
      context += `Next section: ${next.title}\n`;
    }

    // Add style guide if present
    if (doc.styleGuide) {
      context += `\nStyle guide: ${doc.styleGuide.toneDescription ?? ''}\n`;
      context += `Audience: ${doc.styleGuide.audience ?? 'general'}\n`;
      context += `Formality: ${doc.styleGuide.formality ?? 'neutral'}\n`;
    }

    // Add glossary terms if present
    if (doc.glossary.length > 0) {
      const lockedTerms = doc.glossary.filter(g => g.lockedTerminology);
      if (lockedTerms.length > 0) {
        context += `\nLocked terminology:\n`;
        for (const term of lockedTerms) {
          context += `- ${term.term}: ${term.definition}\n`;
        }
      }
    }

    return context;
  }

  async semanticSearch(documentId: string, query: string, topK: number = 5): Promise<{
    sectionId: string;
    sectionTitle: string;
    content: string;
    score: number;
  }[]> {
    const results = await this.semanticProvider.search(query, topK);
    const chunks = this.chunkIndex.get(documentId) ?? [];

    return results
      .map(r => {
        const chunk = chunks.find(c => c.id === r.id);
        if (!chunk) return null;
        return {
          sectionId: chunk.sectionId,
          sectionTitle: chunk.sectionTitle,
          content: chunk.content,
          score: r.score,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }

  getGlossary(documentId: string): { term: string; definition: string; locked: boolean }[] {
    const doc = this.model.getDocument(documentId);
    if (!doc) return [];
    return doc.glossary.map(g => ({
      term: g.term,
      definition: g.definition,
      locked: g.lockedTerminology ?? false,
    }));
  }

  getStyleGuide(documentId: string): string {
    const doc = this.model.getDocument(documentId);
    if (!doc?.styleGuide) return 'No style guide configured.';

    let guide = '';
    if (doc.styleGuide.toneDescription) guide += `Tone: ${doc.styleGuide.toneDescription}\n`;
    if (doc.styleGuide.audience) guide += `Audience: ${doc.styleGuide.audience}\n`;
    if (doc.styleGuide.formality) guide += `Formality: ${doc.styleGuide.formality}\n`;
    if (doc.styleGuide.rules.length > 0) {
      guide += '\nRules:\n';
      for (const rule of doc.styleGuide.rules) {
        guide += `- ${rule.description}\n`;
      }
    }
    return guide;
  }
}
