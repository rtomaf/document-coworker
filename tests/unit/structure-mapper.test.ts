import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { StructureMapper } from '../../src/core/structure-mapper';
import { MarkdownParser } from '../../src/parsers/markdown-parser';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('StructureMapper', () => {
  let model: DocumentModel;
  let mapper: StructureMapper;

  beforeEach(() => {
    model = new DocumentModel();
    mapper = new StructureMapper(model);
    resetIdCounter();
  });

  it('should build a structure map from a parsed document', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science Course', model);

    const map = mapper.buildStructureMap(doc.id);
    expect(map).not.toBeNull();
    expect(map!.title).toBe('Health Science Course');
    expect(map!.totalSections).toBeGreaterThan(0);
    expect(map!.totalWords).toBeGreaterThan(0);
    expect(map!.chapters.length).toBeGreaterThan(0);
  });

  it('should produce a human-readable outline', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science Course', model);

    const outline = mapper.getHumanReadableOutline(doc.id);
    expect(outline).toContain('Health Science Course');
    expect(outline).toContain('Fundamentals of Nutrition');
    expect(outline).toContain('words');
  });

  it('should build a flat index', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const map = mapper.buildStructureMap(doc.id);
    expect(map!.flatIndex.length).toBeGreaterThan(5);

    // Each entry should have path, title, type
    for (const entry of map!.flatIndex) {
      expect(entry.title).toBeTruthy();
      expect(entry.type).toBeTruthy();
    }
  });

  it('should get sections at specific level', () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const parser = new MarkdownParser();
    const doc = parser.parse(content, 'Health Science', model);

    const chapters = mapper.getSectionsAtLevel(doc.id, 1);
    expect(chapters.length).toBeGreaterThanOrEqual(3); // Intro, Ch 1, Ch 2, Ch 3

    const sections = mapper.getSectionsAtLevel(doc.id, 2);
    expect(sections.length).toBeGreaterThan(chapters.length);
  });
});
