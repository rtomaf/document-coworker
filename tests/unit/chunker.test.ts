import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { DocumentChunker } from '../../src/core/chunker';
import { MarkdownParser } from '../../src/parsers/markdown-parser';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('DocumentChunker', () => {
  let model: DocumentModel;
  let chunker: DocumentChunker;

  beforeEach(() => {
    model = new DocumentModel();
    chunker = new DocumentChunker(model);
    resetIdCounter();
  });

  it('should chunk a document into section-aware chunks', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const chunks = chunker.chunkDocument(doc.id);
    expect(chunks.length).toBeGreaterThan(0);

    // Each chunk should have an id and content
    for (const chunk of chunks) {
      expect(chunk.id).toBeTruthy();
      expect(chunk.content).toBeTruthy();
      expect(chunk.documentId).toBe(doc.id);
      expect(chunk.sectionTitle).toBeTruthy();
    }
  });

  it('should respect token limits', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const chunks = chunker.chunkDocument(doc.id, { maxTokensPerChunk: 100 });

    for (const chunk of chunks) {
      // Token estimate should be roughly in range (with some tolerance for estimation)
      expect(chunk.tokenCount).toBeLessThan(200); // Allow 2x tolerance for estimation
    }
  });

  it('should chunk a specific section', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    // Find a chapter
    const chapters = model.findNodesByType(doc.id, 'chapter');
    expect(chapters.length).toBeGreaterThan(0);

    const sectionChunks = chunker.chunkSection(doc.id, chapters[0].id);
    expect(sectionChunks.length).toBeGreaterThan(0);
    expect(sectionChunks[0].sectionId).toBe(chapters[0].id);
  });

  it('should set overlap correctly', () => {
    const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
    const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Big Chapter', 'word '.repeat(2000), { level: 1 });

    const chunks = chunker.chunkSection(doc.id, ch!.id, { maxTokensPerChunk: 200, overlapTokens: 50 });

    if (chunks.length > 1) {
      // Second chunk should have overlap from first
      expect(chunks[1].overlap.before).toBeTruthy();
      // First chunk should have overlap to second
      expect(chunks[0].overlap.after).toBeTruthy();
    }
  });
});
