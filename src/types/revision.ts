/**
 * Revision and diff types for tracking document changes.
 */

export type RevisionStatus = 'pending' | 'approved' | 'rejected' | 'merged';

export type EditOperation = 'rewrite' | 'adapt' | 'summarize' | 'expand' | 'simplify' | 'translate_tone' | 'fix_consistency' | 'custom';

export interface Revision {
  id: string;
  documentId: string;
  sectionId: string;
  operation: EditOperation;
  originalContent: string;
  revisedContent: string;
  rationale?: string;
  status: RevisionStatus;
  createdAt: string;
  updatedAt: string;
  author: string;
  parameters?: RevisionParameters;
  diff?: DiffEntry[];
}

export interface RevisionParameters {
  targetAudience?: string;
  toneGuidance?: string;
  instructions?: string;
  preserveStructure?: boolean;
  preserveNumbering?: boolean;
  addReferencePlaceholders?: boolean;
}

export interface DiffEntry {
  type: 'addition' | 'deletion' | 'unchanged';
  content: string;
  lineNumber?: number;
}

export interface RevisionSummary {
  id: string;
  sectionId: string;
  sectionTitle: string;
  operation: EditOperation;
  status: RevisionStatus;
  createdAt: string;
  wordCountBefore: number;
  wordCountAfter: number;
  changePercentage: number;
}

export interface MergeResult {
  success: boolean;
  mergedSectionIds: string[];
  conflicts: MergeConflict[];
  documentId: string;
  timestamp: string;
}

export interface MergeConflict {
  sectionId: string;
  sectionTitle: string;
  reason: string;
  existingRevisionId?: string;
  conflictingRevisionId?: string;
}

export interface ChangeSummary {
  totalSectionsChanged: number;
  totalRevisionsApplied: number;
  operationBreakdown: Record<EditOperation, number>;
  sectionsAffected: { id: string; title: string; operation: EditOperation }[];
  timestamp: string;
}
