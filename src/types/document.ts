/**
 * Core document model types for Document Coworker.
 * Represents hierarchical document structure with stable IDs,
 * revision tracking, and section-aware metadata.
 */

export type NodeType = 'document' | 'chapter' | 'section' | 'subsection' | 'paragraph' | 'block';

export type SectionStatus = 'draft' | 'revised' | 'approved' | 'merged' | 'rejected';

export interface SourceOffset {
  start: number;
  end: number;
  lineStart: number;
  lineEnd: number;
}

export interface DocumentMetadata {
  title: string;
  author?: string;
  createdAt: string;
  updatedAt: string;
  sourceFormat: 'markdown' | 'plaintext' | 'docx' | 'pdf';
  sourceFileName?: string;
  wordCount: number;
  language?: string;
  tags?: string[];
  customMetadata?: Record<string, unknown>;
}

export interface DocumentNode {
  id: string;
  type: NodeType;
  title: string;
  content: string;
  level: number;
  numbering?: string;
  status: SectionStatus;
  parentId: string | null;
  children: string[];
  sourceOffset?: SourceOffset;
  metadata?: Record<string, unknown>;
}

export interface Document {
  id: string;
  metadata: DocumentMetadata;
  nodes: Map<string, DocumentNode>;
  rootId: string;
  outline: OutlineEntry[];
  glossary: GlossaryEntry[];
  styleGuide?: StyleGuide;
}

export interface OutlineEntry {
  id: string;
  type: NodeType;
  title: string;
  numbering?: string;
  level: number;
  childCount: number;
  wordCount: number;
  status: SectionStatus;
}

export interface GlossaryEntry {
  term: string;
  definition: string;
  aliases?: string[];
  lockedTerminology?: boolean;
}

export interface StyleGuide {
  toneDescription?: string;
  audience?: string;
  formality?: 'informal' | 'neutral' | 'formal' | 'academic';
  rules: StyleRule[];
}

export interface StyleRule {
  id: string;
  description: string;
  examples?: { good: string; bad: string }[];
}

export interface SerializedDocument {
  id: string;
  metadata: DocumentMetadata;
  nodes: Record<string, DocumentNode>;
  rootId: string;
  outline: OutlineEntry[];
  glossary: GlossaryEntry[];
  styleGuide?: StyleGuide;
}
