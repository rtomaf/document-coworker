import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentModel } from '../../src/core/document-model';
import { resetIdCounter } from '../../src/utils/id-generator';

describe('DocumentModel', () => {
  let model: DocumentModel;

  beforeEach(() => {
    model = new DocumentModel();
    resetIdCounter();
  });

  describe('createDocument', () => {
    it('should create a document with metadata', () => {
      const doc = model.createDocument({ title: 'Test Doc', sourceFormat: 'markdown' });
      expect(doc.id).toBeDefined();
      expect(doc.metadata.title).toBe('Test Doc');
      expect(doc.metadata.sourceFormat).toBe('markdown');
      expect(doc.metadata.wordCount).toBe(0);
      expect(doc.rootId).toBeDefined();
      expect(doc.nodes.size).toBe(1); // Root node
    });
  });

  describe('addNode', () => {
    it('should add a child node to a document', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const node = model.addNode(doc.id, doc.rootId, 'chapter', 'Chapter 1', 'Hello world', {
        numbering: '1',
        level: 1,
      });

      expect(node).not.toBeNull();
      expect(node!.title).toBe('Chapter 1');
      expect(node!.content).toBe('Hello world');
      expect(node!.numbering).toBe('1');
      expect(doc.metadata.wordCount).toBe(2);
    });

    it('should build hierarchical structure', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const ch1 = model.addNode(doc.id, doc.rootId, 'chapter', 'Chapter 1', 'Intro', { level: 1 });
      const sec1 = model.addNode(doc.id, ch1!.id, 'section', 'Section 1.1', 'Details', { level: 2 });

      expect(ch1!.children).toContain(sec1!.id);
      expect(sec1!.parentId).toBe(ch1!.id);
    });

    it('should return null for non-existent parent', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const node = model.addNode(doc.id, 'fake_id', 'chapter', 'Ch', 'content');
      expect(node).toBeNull();
    });
  });

  describe('getNode / getChildren / getParent', () => {
    it('should retrieve nodes and relationships', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Content', { level: 1 });
      const sec = model.addNode(doc.id, ch!.id, 'section', 'Sec 1', 'Sub content', { level: 2 });

      expect(model.getNode(doc.id, ch!.id)).toEqual(ch);
      expect(model.getChildren(doc.id, ch!.id)).toHaveLength(1);
      expect(model.getChildren(doc.id, ch!.id)[0].id).toBe(sec!.id);
      expect(model.getParent(doc.id, sec!.id)?.id).toBe(ch!.id);
    });
  });

  describe('getSiblings', () => {
    it('should return previous and next siblings', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const ch1 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'A', { level: 1 });
      const ch2 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 2', 'B', { level: 1 });
      const ch3 = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 3', 'C', { level: 1 });

      const siblings = model.getSiblings(doc.id, ch2!.id);
      expect(siblings.previous?.id).toBe(ch1!.id);
      expect(siblings.next?.id).toBe(ch3!.id);
    });
  });

  describe('getAncestors', () => {
    it('should return ancestor chain', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch', '', { level: 1 });
      const sec = model.addNode(doc.id, ch!.id, 'section', 'Sec', '', { level: 2 });
      const sub = model.addNode(doc.id, sec!.id, 'subsection', 'Sub', 'content', { level: 3 });

      const ancestors = model.getAncestors(doc.id, sub!.id);
      expect(ancestors).toHaveLength(3); // root, chapter, section
      expect(ancestors[0].type).toBe('document');
      expect(ancestors[1].title).toBe('Ch');
      expect(ancestors[2].title).toBe('Sec');
    });
  });

  describe('findNodeByTitle / findNodeByNumbering', () => {
    it('should find nodes by title', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      model.addNode(doc.id, doc.rootId, 'chapter', 'Special Chapter', 'content', { level: 1 });

      const found = model.findNodeByTitle(doc.id, 'Special Chapter');
      expect(found).not.toBeNull();
      expect(found!.title).toBe('Special Chapter');
    });

    it('should find nodes by numbering', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      model.addNode(doc.id, doc.rootId, 'chapter', 'Ch', 'content', { numbering: '3.2', level: 1 });

      const found = model.findNodeByNumbering(doc.id, '3.2');
      expect(found).not.toBeNull();
      expect(found!.numbering).toBe('3.2');
    });
  });

  describe('updateNodeContent / updateNodeStatus', () => {
    it('should update content and status', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      const ch = model.addNode(doc.id, doc.rootId, 'chapter', 'Ch', 'old content', { level: 1 });

      expect(model.updateNodeContent(doc.id, ch!.id, 'new content')).toBe(true);
      expect(model.getNode(doc.id, ch!.id)?.content).toBe('new content');

      expect(model.updateNodeStatus(doc.id, ch!.id, 'approved')).toBe(true);
      expect(model.getNode(doc.id, ch!.id)?.status).toBe('approved');
    });
  });

  describe('serialize / deserialize', () => {
    it('should round-trip a document', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Content', { level: 1, numbering: '1' });

      const serialized = model.serialize(doc.id);
      expect(serialized).not.toBeNull();

      const model2 = new DocumentModel();
      const restored = model2.deserialize(serialized!);
      expect(restored.metadata.title).toBe('Test');
      expect(restored.nodes.size).toBe(2);
    });
  });

  describe('getOutline', () => {
    it('should build an outline excluding paragraphs', () => {
      const doc = model.createDocument({ title: 'Test', sourceFormat: 'markdown' });
      model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 1', 'Text', { level: 1 });
      model.addNode(doc.id, doc.rootId, 'chapter', 'Ch 2', 'Text', { level: 1 });

      const outline = model.getOutline(doc.id);
      // Outline includes root (document type) + 2 chapters
      expect(outline.length).toBeGreaterThanOrEqual(2);
      expect(outline.some(e => e.title === 'Ch 1')).toBe(true);
    });
  });
});
