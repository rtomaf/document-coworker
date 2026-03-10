import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { RevisionStore } from '../../src/core/revision-store';
import { DocumentExporter } from '../../src/core/exporter';
import { MarkdownParser } from '../../src/parsers/markdown-parser';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('DocumentExporter', () => {
  let model: DocumentModel;
  let store: RevisionStore;
  let exporter: DocumentExporter;

  beforeEach(() => {
    model = new DocumentModel();
    store = new RevisionStore();
    exporter = new DocumentExporter(model, store);
    resetIdCounter();
  });

  it('should export as markdown', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const result = exporter.export(doc.id, { format: 'markdown', includeMetadata: true });
    expect(result).not.toBeNull();
    expect(result!.format).toBe('markdown');
    expect(result!.content).toContain('Health Science');
    expect(result!.mimeType).toBe('text/markdown');
    expect(result!.filename).toContain('.md');
  });

  it('should export markdown with table of contents', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const result = exporter.export(doc.id, { format: 'markdown', includeToc: true });
    expect(result!.content).toContain('Table of Contents');
  });

  it('should export as JSON', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const result = exporter.export(doc.id, { format: 'json' });
    expect(result).not.toBeNull();
    expect(result!.format).toBe('json');
    const parsed = JSON.parse(result!.content);
    expect(parsed.document).toBeDefined();
    expect(parsed.document.metadata.title).toBe('Health Science');
  });

  it('should export sections dump', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const result = exporter.export(doc.id, { format: 'sections' });
    expect(result).not.toBeNull();
    const sections = JSON.parse(result!.content);
    expect(sections.length).toBeGreaterThan(0);
    expect(sections[0].title).toBeTruthy();
    expect(sections[0].content).toBeDefined();
  });

  it('should export diff report', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Original text', { level: 1 });

    store.createRevision(doc.id, ch!.id, 'rewrite', 'Original text', 'Revised text', {
      rationale: 'Better wording',
    });

    const result = exporter.export(doc.id, { format: 'diff' });
    expect(result).not.toBeNull();
    expect(result!.content).toContain('Revision Diff Report');
    expect(result!.content).toContain('rewrite');
  });

  it('should export DOCX intermediate', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const result = exporter.export(doc.id, { format: 'docx_intermediate' });
    expect(result).not.toBeNull();
    const intermediate = JSON.parse(result!.content);
    expect(intermediate.metadata).toBeDefined();
    expect(intermediate.sections).toBeDefined();
    expect(intermediate.sections.length).toBeGreaterThan(0);
    expect(intermediate.sections[0].style).toBeTruthy();
  });

  it('should return null for non-existent document', () => {
    const result = exporter.export('fake_id', { format: 'markdown' });
    expect(result).toBeNull();
  });
});
