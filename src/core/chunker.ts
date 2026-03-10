/**
 * Smart document chunker — section-aware, token-aware chunking with overlap.
 */

import { DocumentModel } from './document-model';
import { Chunk, ChunkMetadata, ChunkingOptions, DEFAULT_CHUNKING_OPTIONS } from '../types/chunk';
import { DocumentNode } from '../types/document';
import { estimateTokens } from '../utils/token-counter';
import { generateChunkId } from '../utils/id-generator';

export class DocumentChunker {
  private model: DocumentModel;

  constructor(model: DocumentModel) {
    this.model = model;
  }

  chunkDocument(documentId: string, options?: Partial<ChunkingOptions>): Chunk[] {
    const doc = this.model.getDocument(documentId);
    if (!doc) return [];

    const opts = { ...DEFAULT_CHUNKING_OPTIONS, ...options };
    const allChunks: Chunk[] = [];

    // Get leaf-level content nodes (sections with actual content)
    const contentNodes = this.getContentNodes(documentId);

    for (const node of contentNodes) {
      const nodeChunks = this.chunkNode(documentId, node, opts);
      allChunks.push(...nodeChunks);
    }

    return allChunks;
  }

  chunkSection(documentId: string, sectionId: string, options?: Partial<ChunkingOptions>): Chunk[] {
    const node = this.model.getNode(documentId, sectionId);
    if (!node) return [];

    const opts = { ...DEFAULT_CHUNKING_OPTIONS, ...options };
    const fullContent = this.model.getFullSectionContent(documentId, sectionId);

    return this.chunkText(documentId, sectionId, node.title, fullContent, node.level, opts);
  }

  private getContentNodes(documentId: string): DocumentNode[] {
    const doc = this.model.getDocument(documentId);
    if (!doc) return [];

    const nodes: DocumentNode[] = [];
    for (const node of doc.nodes.values()) {
      if (node.content.trim() && node.type !== 'document') {
        // Only include leaf nodes or nodes with direct content
        const hasContentChildren = node.children.some(childId => {
          const child = doc.nodes.get(childId);
          return child && child.content.trim();
        });
        if (!hasContentChildren || node.content.trim()) {
          nodes.push(node);
        }
      }
    }
    return nodes;
  }

  private chunkNode(documentId: string, node: DocumentNode, opts: ChunkingOptions): Chunk[] {
    const content = opts.includeHeadingsInChunks
      ? `${'#'.repeat(node.level)} ${node.title}\n\n${node.content}`
      : node.content;

    return this.chunkText(documentId, node.id, node.title, content, node.level, opts);
  }

  private chunkText(
    documentId: string,
    sectionId: string,
    sectionTitle: string,
    content: string,
    level: number,
    opts: ChunkingOptions
  ): Chunk[] {
    const tokens = estimateTokens(content);

    if (tokens <= opts.maxTokensPerChunk) {
      return [{
        id: generateChunkId(),
        documentId,
        sectionId,
        sectionTitle,
        content,
        index: 0,
        totalChunks: 1,
        tokenCount: tokens,
        overlap: { before: '', after: '' },
        metadata: {
          level,
          isFirstChunk: true,
          isLastChunk: true,
          startOffset: 0,
          endOffset: content.length,
        },
      }];
    }

    // Split by paragraphs first, then by sentences if needed
    const paragraphs = content.split(/\n\n+/);
    const chunks: Chunk[] = [];
    let currentContent = '';
    let currentTokens = 0;
    let startOffset = 0;

    for (const para of paragraphs) {
      const paraTokens = estimateTokens(para);

      if (paraTokens > opts.maxTokensPerChunk) {
        // Flush current
        if (currentContent) {
          chunks.push(this.createChunk(documentId, sectionId, sectionTitle, currentContent, level, startOffset));
          startOffset += currentContent.length;
          currentContent = '';
          currentTokens = 0;
        }
        // Split large paragraph by sentences
        const sentences = para.match(/[^.!?]+[.!?]+\s*/g) || [para];
        for (const sentence of sentences) {
          const sentTokens = estimateTokens(sentence);
          if (currentTokens + sentTokens > opts.maxTokensPerChunk && currentContent) {
            chunks.push(this.createChunk(documentId, sectionId, sectionTitle, currentContent, level, startOffset));
            startOffset += currentContent.length;
            currentContent = '';
            currentTokens = 0;
          }
          currentContent += sentence;
          currentTokens += sentTokens;
        }
      } else if (currentTokens + paraTokens > opts.maxTokensPerChunk) {
        chunks.push(this.createChunk(documentId, sectionId, sectionTitle, currentContent, level, startOffset));
        startOffset += currentContent.length;
        currentContent = para + '\n\n';
        currentTokens = paraTokens;
      } else {
        currentContent += para + '\n\n';
        currentTokens += paraTokens;
      }
    }

    if (currentContent.trim()) {
      chunks.push(this.createChunk(documentId, sectionId, sectionTitle, currentContent, level, startOffset));
    }

    // Set totalChunks and overlap
    const totalChunks = chunks.length;
    for (let i = 0; i < chunks.length; i++) {
      chunks[i].totalChunks = totalChunks;
      chunks[i].index = i;
      chunks[i].metadata.isFirstChunk = i === 0;
      chunks[i].metadata.isLastChunk = i === totalChunks - 1;

      // Add overlap
      if (i > 0) {
        chunks[i].overlap.before = this.getOverlapText(chunks[i - 1].content, opts.overlapTokens, 'end');
      }
      if (i < chunks.length - 1) {
        chunks[i].overlap.after = this.getOverlapText(chunks[i + 1].content, opts.overlapTokens, 'start');
      }
    }

    return chunks;
  }

  private createChunk(
    documentId: string,
    sectionId: string,
    sectionTitle: string,
    content: string,
    level: number,
    startOffset: number
  ): Chunk {
    return {
      id: generateChunkId(),
      documentId,
      sectionId,
      sectionTitle,
      content: content.trim(),
      index: 0,
      totalChunks: 0,
      tokenCount: estimateTokens(content),
      overlap: { before: '', after: '' },
      metadata: {
        level,
        isFirstChunk: false,
        isLastChunk: false,
        startOffset,
        endOffset: startOffset + content.length,
      },
    };
  }

  private getOverlapText(content: string, maxTokens: number, position: 'start' | 'end'): string {
    const words = content.split(/\s+/);
    const maxWords = Math.floor(maxTokens / 1.3);
    if (words.length <= maxWords) return content;

    if (position === 'start') {
      return words.slice(0, maxWords).join(' ') + '...';
    }
    return '...' + words.slice(-maxWords).join(' ');
  }
}
