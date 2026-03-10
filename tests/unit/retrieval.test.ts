import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { RetrievalEngine, InMemorySemanticProvider } from '../../src/core/retrieval';
import { MarkdownParser } from '../../src/parsers/markdown-parser';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('RetrievalEngine', () => {
  let model: DocumentModel;
  let retrieval: RetrievalEngine;

  beforeEach(() => {
    model = new DocumentModel();
    retrieval = new RetrievalEngine(model, new InMemorySemanticProvider());
    resetIdCounter();
  });

  it('should index a document and retrieve by chapter number', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const node = retrieval.getByChapterNumber(doc.id, 1);
    // Chapter 1 should be about Nutrition
    expect(node).not.toBeNull();
  });

  it('should retrieve by section title', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const node = retrieval.getBySectionTitle(doc.id, 'Macronutrients');
    expect(node).not.toBeNull();
    expect(node!.title).toContain('Macronutrients');
  });

  it('should retrieve neighboring context', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    // Find a section
    const sections = model.findNodesByType(doc.id, 'section');
    expect(sections.length).toBeGreaterThan(0);

    const ctx = retrieval.getNeighboringContext(doc.id, sections[0].id);
    expect(ctx.ancestors.length).toBeGreaterThan(0);
  });

  it('should get minimal context for a section', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const sections = model.findNodesByType(doc.id, 'section');
    const ctx = retrieval.getMinimalContext(doc.id, sections[0].id);

    expect(ctx).toContain('Document: Health Science');
    expect(ctx).toContain('Location:');
  });

  it('should perform semantic search', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    await retrieval.indexDocument(doc.id);

    const results = await retrieval.semanticSearch(doc.id, 'protein nutrition amino acids', 3);
    expect(results.length).toBeGreaterThan(0);
  });

  it('should return glossary and style guide', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    model.setGlossary(doc.id, [
      { term: 'AI', definition: 'Artificial Intelligence', lockedTerminology: true },
    ]);
    model.setStyleGuide(doc.id, {
      toneDescription: 'Professional and clear',
      audience: 'engineers',
      formality: 'formal',
      rules: [{ id: '1', description: 'Use active voice' }],
    });

    const glossary = retrieval.getGlossary(doc.id);
    expect(glossary.length).toBe(1);
    expect(glossary[0].locked).toBe(true);

    const guide = retrieval.getStyleGuide(doc.id);
    expect(guide).toContain('Professional and clear');
    expect(guide).toContain('formal');
  });
});
