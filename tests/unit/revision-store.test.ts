import { describe, it, expect, beforeEach } from 'vitest';
import { RevisionStore } from '../../src/core/revision-store';
import { resetIdCounter } from '../../src/utils/id-generator';

describe('RevisionStore', () => {
  let store: RevisionStore;

  beforeEach(() => {
    store = new RevisionStore();
    resetIdCounter();
  });

  it('should create a revision', () => {
    const rev = store.createRevision('doc1', 'sec1', 'rewrite', 'old text', 'new text', {
      rationale: 'Improved clarity',
    });

    expect(rev.id).toBeDefined();
    expect(rev.status).toBe('pending');
    expect(rev.originalContent).toBe('old text');
    expect(rev.revisedContent).toBe('new text');
    expect(rev.diff).toBeDefined();
  });

  it('should approve a revision', () => {
    const rev = store.createRevision('doc1', 'sec1', 'rewrite', 'old', 'new');
    expect(store.approveRevision(rev.id)).toBe(true);
    expect(store.getRevision(rev.id)?.status).toBe('approved');
  });

  it('should reject a revision', () => {
    const rev = store.createRevision('doc1', 'sec1', 'rewrite', 'old', 'new');
    expect(store.rejectRevision(rev.id, 'Not good enough')).toBe(true);
    expect(store.getRevision(rev.id)?.status).toBe('rejected');
  });

  it('should not approve an already rejected revision', () => {
    const rev = store.createRevision('doc1', 'sec1', 'rewrite', 'old', 'new');
    store.rejectRevision(rev.id);
    expect(store.approveRevision(rev.id)).toBe(false);
  });

  it('should mark approved revision as merged', () => {
    const rev = store.createRevision('doc1', 'sec1', 'rewrite', 'old', 'new');
    store.approveRevision(rev.id);
    expect(store.markMerged(rev.id)).toBe(true);
    expect(store.getRevision(rev.id)?.status).toBe('merged');
  });

  it('should get revisions by document and status', () => {
    store.createRevision('doc1', 'sec1', 'rewrite', 'a', 'b');
    store.createRevision('doc1', 'sec2', 'adapt', 'c', 'd');
    store.createRevision('doc2', 'sec3', 'rewrite', 'e', 'f');

    expect(store.getRevisionsForDocument('doc1').length).toBe(2);
    expect(store.getRevisionsForDocument('doc2').length).toBe(1);

    const rev = store.getRevisionsForDocument('doc1')[0];
    store.approveRevision(rev.id);
    expect(store.getApprovedRevisions('doc1').length).toBe(1);
    expect(store.getPendingRevisions('doc1').length).toBe(1);
  });

  it('should get latest revision for section', () => {
    store.createRevision('doc1', 'sec1', 'rewrite', 'a', 'b');
    const rev2 = store.createRevision('doc1', 'sec1', 'adapt', 'a', 'c');

    const latest = store.getLatestRevisionForSection('doc1', 'sec1');
    expect(latest?.id).toBe(rev2.id);
  });

  it('should detect conflicting revisions', () => {
    store.createRevision('doc1', 'sec1', 'rewrite', 'a', 'b');
    expect(store.hasConflictingRevision('doc1', 'sec1')).toBe(true);
    expect(store.hasConflictingRevision('doc1', 'sec2')).toBe(false);
  });

  it('should generate change summary', () => {
    const rev1 = store.createRevision('doc1', 'sec1', 'rewrite', 'a', 'b');
    const rev2 = store.createRevision('doc1', 'sec2', 'adapt', 'c', 'd');
    store.approveRevision(rev1.id);
    store.markMerged(rev1.id);
    store.approveRevision(rev2.id);
    store.markMerged(rev2.id);

    const summary = store.generateChangeSummary('doc1');
    expect(summary.totalSectionsChanged).toBe(2);
    expect(summary.totalRevisionsApplied).toBe(2);
    expect(summary.operationBreakdown.rewrite).toBe(1);
    expect(summary.operationBreakdown.adapt).toBe(1);
  });
});
