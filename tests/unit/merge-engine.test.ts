import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { RevisionStore } from '../../src/core/revision-store';
import { MergeEngine } from '../../src/core/merge-engine';
import { resetIdCounter } from '../../src/utils/id-generator';

describe('MergeEngine', () => {
  let model: DocumentModel;
  let store: RevisionStore;
  let engine: MergeEngine;

  beforeEach(() => {
    model = new DocumentModel();
    store = new RevisionStore();
    engine = new MergeEngine(model, store);
    resetIdCounter();
  });

  it('should merge an approved revision', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Original content', { level: 1 });

    const rev = store.createRevision(doc.id, ch!.id, 'rewrite', 'Original content', 'Revised content');
    store.approveRevision(rev.id);

    const result = engine.mergeRevision(doc.id, rev.id);
    expect(result.success).toBe(true);
    expect(result.mergedSectionIds).toContain(ch!.id);

    // Verify content was updated
    expect(model.getNode(doc.id, ch!.id)?.content).toBe('Revised content');
    expect(store.getRevision(rev.id)?.status).toBe('merged');
  });

  it('should reject merging a non-approved revision', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Content', { level: 1 });

    const rev = store.createRevision(doc.id, ch!.id, 'rewrite', 'Content', 'New content');
    // Not approved

    const result = engine.mergeRevision(doc.id, rev.id);
    expect(result.success).toBe(false);
    expect(result.conflicts.length).toBeGreaterThan(0);
  });

  it('should detect content drift', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Original', { level: 1 });

    const rev = store.createRevision(doc.id, ch!.id, 'rewrite', 'Original', 'Revised');
    store.approveRevision(rev.id);

    // Modify the section content after revision was created (simulating drift)
    model.updateNodeContent(doc.id, ch!.id, 'Modified externally');

    const result = engine.mergeRevision(doc.id, rev.id);
    expect(result.success).toBe(false);
    expect(result.conflicts[0].reason).toContain('content drift');
  });

  it('should merge all approved revisions', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch1 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Content A', { level: 1 });
    const ch2 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 2', 'Content B', { level: 1 });

    const rev1 = store.createRevision(doc.id, ch1!.id, 'rewrite', 'Content A', 'New A');
    const rev2 = store.createRevision(doc.id, ch2!.id, 'rewrite', 'Content B', 'New B');
    store.approveRevision(rev1.id);
    store.approveRevision(rev2.id);

    const result = engine.mergeAllApproved(doc.id);
    expect(result.success).toBe(true);
    expect(result.mergedSectionIds.length).toBe(2);
  });

  it('should preview merge', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Content', { level: 1 });

    const rev = store.createRevision(doc.id, ch!.id, 'rewrite', 'Content', 'New');
    store.approveRevision(rev.id);

    const preview = engine.previewMerge(doc.id);
    expect(preview.sectionsToMerge.length).toBe(1);
    expect(preview.potentialConflicts.length).toBe(0);
  });
});
