/**
 * Merge engine — safely merges approved revisions into the master document.
 * Prevents accidental overwrites, detects conflicts, preserves version history.
 */

import { DocumentModel } from './document-model';
import { RevisionStore } from './revision-store';
import { MergeResult, MergeConflict, Revision } from '../types/revision';

export class MergeEngine {
  private model: DocumentModel;
  private revisionStore: RevisionStore;

  constructor(model: DocumentModel, revisionStore: RevisionStore) {
    this.model = model;
    this.revisionStore = revisionStore;
  }

  /**
   * Merge a single approved revision into the master document.
   */
  mergeRevision(documentId: string, revisionId: string): MergeResult {
    const revision = this.revisionStore.getRevision(revisionId);
    if (!revision) {
      return this.failResult(documentId, [], [{
        sectionId: '',
        sectionTitle: '',
        reason: `Revision ${revisionId} not found`,
      }]);
    }

    if (revision.status !== 'approved') {
      return this.failResult(documentId, [], [{
        sectionId: revision.sectionId,
        sectionTitle: '',
        reason: `Revision ${revisionId} is not approved (status: ${revision.status})`,
      }]);
    }

    if (revision.documentId !== documentId) {
      return this.failResult(documentId, [], [{
        sectionId: revision.sectionId,
        sectionTitle: '',
        reason: `Revision ${revisionId} belongs to a different document`,
      }]);
    }

    // Verify section still exists
    const node = this.model.getNode(documentId, revision.sectionId);
    if (!node) {
      return this.failResult(documentId, [], [{
        sectionId: revision.sectionId,
        sectionTitle: '',
        reason: `Section ${revision.sectionId} no longer exists in the document`,
      }]);
    }

    // Check for content drift (the section was modified since the revision was created)
    if (node.content !== revision.originalContent) {
      return this.failResult(documentId, [], [{
        sectionId: revision.sectionId,
        sectionTitle: node.title,
        reason: 'Section content has changed since revision was created (content drift). Please review and create a new revision.',
        existingRevisionId: revisionId,
      }]);
    }

    // Apply the merge
    const updated = this.model.updateNodeContent(documentId, revision.sectionId, revision.revisedContent);
    if (!updated) {
      return this.failResult(documentId, [], [{
        sectionId: revision.sectionId,
        sectionTitle: node.title,
        reason: 'Failed to update section content',
      }]);
    }

    // Update section status
    this.model.updateNodeStatus(documentId, revision.sectionId, 'merged');
    this.revisionStore.markMerged(revisionId);

    return {
      success: true,
      mergedSectionIds: [revision.sectionId],
      conflicts: [],
      documentId,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Merge all approved revisions for a document.
   */
  mergeAllApproved(documentId: string): MergeResult {
    const approved = this.revisionStore.getApprovedRevisions(documentId);
    if (approved.length === 0) {
      return {
        success: true,
        mergedSectionIds: [],
        conflicts: [],
        documentId,
        timestamp: new Date().toISOString(),
      };
    }

    // Group by section and pick latest per section
    const latestPerSection = this.getLatestPerSection(approved);
    const mergedSections: string[] = [];
    const conflicts: MergeConflict[] = [];

    // Sort by document order (to prevent cascading conflicts)
    for (const revision of latestPerSection) {
      const result = this.mergeRevision(documentId, revision.id);
      if (result.success) {
        mergedSections.push(...result.mergedSectionIds);
      } else {
        conflicts.push(...result.conflicts);
      }
    }

    return {
      success: conflicts.length === 0,
      mergedSectionIds: mergedSections,
      conflicts,
      documentId,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Preview what would happen if all approved revisions were merged.
   */
  previewMerge(documentId: string): {
    sectionsToMerge: { sectionId: string; sectionTitle: string; revisionId: string }[];
    potentialConflicts: MergeConflict[];
  } {
    const approved = this.revisionStore.getApprovedRevisions(documentId);
    const latestPerSection = this.getLatestPerSection(approved);

    const sectionsToMerge: { sectionId: string; sectionTitle: string; revisionId: string }[] = [];
    const potentialConflicts: MergeConflict[] = [];

    for (const revision of latestPerSection) {
      const node = this.model.getNode(documentId, revision.sectionId);
      if (!node) {
        potentialConflicts.push({
          sectionId: revision.sectionId,
          sectionTitle: '',
          reason: 'Section no longer exists',
        });
        continue;
      }

      if (node.content !== revision.originalContent) {
        potentialConflicts.push({
          sectionId: revision.sectionId,
          sectionTitle: node.title,
          reason: 'Content drift detected',
          existingRevisionId: revision.id,
        });
        continue;
      }

      sectionsToMerge.push({
        sectionId: revision.sectionId,
        sectionTitle: node.title,
        revisionId: revision.id,
      });
    }

    return { sectionsToMerge, potentialConflicts };
  }

  private getLatestPerSection(revisions: Revision[]): Revision[] {
    const sectionMap = new Map<string, Revision>();
    for (const rev of revisions) {
      const existing = sectionMap.get(rev.sectionId);
      if (!existing || rev.createdAt > existing.createdAt) {
        sectionMap.set(rev.sectionId, rev);
      }
    }
    return Array.from(sectionMap.values());
  }

  private failResult(documentId: string, merged: string[], conflicts: MergeConflict[]): MergeResult {
    return {
      success: false,
      mergedSectionIds: merged,
      conflicts,
      documentId,
      timestamp: new Date().toISOString(),
    };
  }
}
