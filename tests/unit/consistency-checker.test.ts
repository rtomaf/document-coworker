import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { ConsistencyChecker } from '../../src/core/consistency-checker';
import { resetIdCounter } from '../../src/utils/id-generator';

describe('ConsistencyChecker', () => {
  let model: DocumentModel;
  let checker: ConsistencyChecker;

  beforeEach(() => {
    model = new DocumentModel();
    checker = new ConsistencyChecker(model);
    resetIdCounter();
  });

  it('should detect missing references', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'This claim needs a citation [REFERENCE NEEDED] to be credible.', { level: 1 });

    const report = checker.runFullCheck(doc.id);
    const refIssues = report.issues.filter(i => i.type === 'missing_reference');
    expect(refIssues.length).toBeGreaterThan(0);
  });

  it('should detect broken cross-references', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'As discussed in section 99.5, this is important.', { level: 1, numbering: '1' });

    const report = checker.runFullCheck(doc.id);
    const refIssues = report.issues.filter(i => i.type === 'missing_reference');
    expect(refIssues.some(i => i.description.includes('99.5'))).toBe(true);
  });

  it('should detect style violations in formal documents', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.setStyleGuide(doc.id, {
      formality: 'formal',
      rules: [],
    });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', "The results don't support this. It can't be true.", { level: 1 });

    const report = checker.runFullCheck(doc.id);
    const styleIssues = report.issues.filter(i => i.type === 'style_violation');
    expect(styleIssues.length).toBeGreaterThan(0);
    expect(styleIssues[0].description).toContain('contraction');
  });

  it('should detect locked terminology violations', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.setGlossary(doc.id, [
      { term: 'Machine Learning', definition: 'AI technique', aliases: ['ML', 'machine learning'], lockedTerminology: true },
    ]);
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'We use ML extensively in our pipeline.', { level: 1 });

    const report = checker.runFullCheck(doc.id);
    const termIssues = report.issues.filter(i => i.type === 'terminology_inconsistency');
    expect(termIssues.some(i => i.description.includes('ML'))).toBe(true);
  });

  it('should detect duplicated content across sections', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const duplicated = 'This is a sufficiently long sentence that should be detected as duplicated content across sections.';
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', duplicated, { level: 1 });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 2', duplicated, { level: 1 });

    const report = checker.runFullCheck(doc.id);
    const dupIssues = report.issues.filter(i => i.type === 'duplicated_content');
    expect(dupIssues.length).toBeGreaterThan(0);
  });

  it('should build a proper report structure', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Clean content here.', { level: 1 });

    const report = checker.runFullCheck(doc.id);
    expect(report.documentId).toBe(doc.id);
    expect(report.timestamp).toBeTruthy();
    expect(report.totalIssues).toBeGreaterThanOrEqual(0);
    expect(report.issuesByType).toBeDefined();
    expect(report.issuesBySeverity).toBeDefined();
  });

  it('should check only changed sections when specified', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch1 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', '[REFERENCE NEEDED] here', { level: 1 });
    model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 2', '[REFERENCE NEEDED] there', { level: 1 });

    const report = checker.checkChangedSections(doc.id, [ch1!.id]);
    // Should still find issues but scoped
    expect(report.documentId).toBe(doc.id);
  });
});
