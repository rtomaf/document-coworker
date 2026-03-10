/**
 * Chunking types for section-aware, token-aware document splitting.
 */

export interface Chunk {
  id: string;
  documentId: string;
  sectionId: string;
  sectionTitle: string;
  content: string;
  index: number;
  totalChunks: number;
  tokenCount: number;
  overlap: {
    before: string;
    after: string;
  };
  metadata: ChunkMetadata;
}

export interface ChunkMetadata {
  chapterNumber?: number;
  sectionNumber?: string;
  level: number;
  parentSectionId?: string;
  parentSectionTitle?: string;
  isFirstChunk: boolean;
  isLastChunk: boolean;
  startOffset: number;
  endOffset: number;
}

export interface ChunkingOptions {
  maxTokensPerChunk: number;
  overlapTokens: number;
  respectSectionBoundaries: boolean;
  includeHeadingsInChunks: boolean;
  minChunkTokens: number;
}

export const DEFAULT_CHUNKING_OPTIONS: ChunkingOptions = {
  maxTokensPerChunk: 2000,
  overlapTokens: 200,
  respectSectionBoundaries: true,
  includeHeadingsInChunks: true,
  minChunkTokens: 100,
};
