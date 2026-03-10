/**
 * Revision store — manages pending, approved, rejected, and merged revisions.
 * Each revision is traceable and auditable.
 */

import {
  Revision, RevisionStatus, EditOperation,
  RevisionParameters, RevisionSummary, ChangeSummary,
} from '../types/revision';
import { generateRevisionId } from '../utils/id-generator';
import { computeDiff, computeChangePercentage } from '../utils/diff';
import { countWords } from '../utils/token-counter';

export class RevisionStore {
  private revisions: Map<string, Revision> = new Map();

  createRevision(
    documentId: string,
    sectionId: string,
    operation: EditOperation,
    originalContent: string,
    revisedContent: string,
    options?: {
      rationale?: string;
      author?: string;
      parameters?: RevisionParameters;
    }
  ): Revision {
    const id = generateRevisionId();
    const now = new Date().toISOString();
    const diff = computeDiff(originalContent, revisedContent);

    const revision: Revision = {
      id,
      documentId,
      sectionId,
      operation,
      originalContent,
      revisedContent,
      rationale: options?.rationale,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      author: options?.author ?? 'system',
      parameters: options?.parameters,
      diff,
    };

    this.revisions.set(id, revision);
    return revision;
  }

  getRevision(id: string): Revision | null {
    return this.revisions.get(id) ?? null;
  }

  approveRevision(id: string): boolean {
    const rev = this.revisions.get(id);
    if (!rev || rev.status !== 'pending') return false;
    rev.status = 'approved';
    rev.updatedAt = new Date().toISOString();
    return true;
  }

  rejectRevision(id: string, reason?: string): boolean {
    const rev = this.revisions.get(id);
    if (!rev || rev.status !== 'pending') return false;
    rev.status = 'rejected';
    rev.updatedAt = new Date().toISOString();
    if (reason) {
      rev.rationale = (rev.rationale ? rev.rationale + '\n\n' : '') + `Rejection reason: ${reason}`;
    }
    return true;
  }

  markMerged(id: string): boolean {
    const rev = this.revisions.get(id);
    if (!rev || rev.status !== 'approved') return false;
    rev.status = 'merged';
    rev.updatedAt = new Date().toISOString();
    return true;
  }

  getRevisionsForDocument(documentId: string, status?: RevisionStatus): Revision[] {
    return Array.from(this.revisions.values())
      .filter(r => r.documentId === documentId && (!status || r.status === status));
  }

  getRevisionsForSection(documentId: string, sectionId: string, status?: RevisionStatus): Revision[] {
    return Array.from(this.revisions.values())
      .filter(r =>
        r.documentId === documentId &&
        r.sectionId === sectionId &&
        (!status || r.status === status)
      );
  }

  getLatestRevisionForSection(documentId: string, sectionId: string): Revision | null {
    const revisions = this.getRevisionsForSection(documentId, sectionId);
    if (revisions.length === 0) return null;
    // Sort by createdAt descending, use id as tiebreaker for same-millisecond creation
    return revisions.sort((a, b) => {
      const timeDiff = b.createdAt.localeCompare(a.createdAt);
      if (timeDiff !== 0) return timeDiff;
      return b.id.localeCompare(a.id);
    })[0];
  }

  getApprovedRevisions(documentId: string): Revision[] {
    return this.getRevisionsForDocument(documentId, 'approved');
  }

  getPendingRevisions(documentId: string): Revision[] {
    return this.getRevisionsForDocument(documentId, 'pending');
  }

  getRevisionSummaries(documentId: string): RevisionSummary[] {
    return this.getRevisionsForDocument(documentId).map(rev => ({
      id: rev.id,
      sectionId: rev.sectionId,
      sectionTitle: '',  // Caller should populate from document model
      operation: rev.operation,
      status: rev.status,
      createdAt: rev.createdAt,
      wordCountBefore: countWords(rev.originalContent),
      wordCountAfter: countWords(rev.revisedContent),
      changePercentage: computeChangePercentage(rev.originalContent, rev.revisedContent),
    }));
  }

  generateChangeSummary(documentId: string): ChangeSummary {
    const merged = this.getRevisionsForDocument(documentId, 'merged');
    const breakdown: Record<EditOperation, number> = {
      rewrite: 0,
      adapt: 0,
      summarize: 0,
      expand: 0,
      simplify: 0,
      translate_tone: 0,
      fix_consistency: 0,
      custom: 0,
    };

    const sectionsAffected: { id: string; title: string; operation: EditOperation }[] = [];

    for (const rev of merged) {
      breakdown[rev.operation] = (breakdown[rev.operation] ?? 0) + 1;
      sectionsAffected.push({ id: rev.sectionId, title: '', operation: rev.operation });
    }

    return {
      totalSectionsChanged: new Set(merged.map(r => r.sectionId)).size,
      totalRevisionsApplied: merged.length,
      operationBreakdown: breakdown,
      sectionsAffected,
      timestamp: new Date().toISOString(),
    };
  }

  hasConflictingRevision(documentId: string, sectionId: string): boolean {
    const pending = this.getRevisionsForSection(documentId, sectionId, 'pending');
    const approved = this.getRevisionsForSection(documentId, sectionId, 'approved');
    return pending.length > 0 || approved.length > 0;
  }

  clear(documentId?: string): void {
    if (documentId) {
      for (const [id, rev] of this.revisions) {
        if (rev.documentId === documentId) {
          this.revisions.delete(id);
        }
      }
    } else {
      this.revisions.clear();
    }
  }
}
