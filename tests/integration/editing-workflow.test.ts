import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentCoworkerPlugin } from '../../src/plugin';
import { MockLLMProvider } from '../../src/llm/mock-provider';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('Editing Workflow (Integration)', () => {
  let plugin: DocumentCoworkerPlugin;
  let mockLLM: MockLLMProvider;

  beforeEach(() => {
    mockLLM = new MockLLMProvider();
    mockLLM.setDefaultResponse('This is the rewritten content with improved clarity and precision.');
    plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });
    resetIdCounter();
  });

  it('should load, map, and list sections of a document', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');

    // Load
    const loadResult = await plugin.executeTool('load_document', {
      content,
      title: 'Health Science Course',
      format: 'markdown',
    });
    expect(loadResult.success).toBe(true);
    const docId = (loadResult.data as { documentId: string }).documentId;

    // Map structure
    const mapResult = await plugin.executeTool('map_document_structure', { documentId: docId });
    expect(mapResult.success).toBe(true);
    expect((mapResult.data as { structure: { totalSections: number } }).structure.totalSections).toBeGreaterThan(5);

    // List sections
    const listResult = await plugin.executeTool('list_sections', { documentId: docId });
    expect(listResult.success).toBe(true);
    expect((listResult.data as { totalCount: number }).totalCount).toBeGreaterThan(5);
  });

  it('should get a section with neighboring context', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');

    const loadResult = await plugin.executeTool('load_document', { content, title: 'HS', format: 'markdown' });
    const docId = (loadResult.data as { documentId: string }).documentId;

    // Get section by title
    const sectionResult = await plugin.executeTool('get_section', {
      documentId: docId,
      title: 'Macronutrients',
    });
    expect(sectionResult.success).toBe(true);
    const sectionId = (sectionResult.data as { id: string }).id;

    // Get context
    const ctxResult = await plugin.executeTool('get_neighboring_context', {
      documentId: docId,
      sectionId,
    });
    expect(ctxResult.success).toBe(true);
    const ctxData = ctxResult.data as { ancestors: unknown[]; minimalContext: string };
    expect(ctxData.ancestors.length).toBeGreaterThan(0);
    expect(ctxData.minimalContext).toContain('Document:');
  });

  it('should rewrite a section and create a revision', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');

    const loadResult = await plugin.executeTool('load_document', { content, title: 'HS', format: 'markdown' });
    const docId = (loadResult.data as { documentId: string }).documentId;

    // Get a section
    const sectionResult = await plugin.executeTool('get_section', {
      documentId: docId,
      title: 'Macronutrients',
    });
    const sectionId = (sectionResult.data as { id: string }).id;

    // Rewrite
    const rewriteResult = await plugin.executeTool('rewrite_section', {
      documentId: docId,
      sectionId,
      instructions: 'Make it more scientific',
    });
    expect(rewriteResult.success).toBe(true);
    const rewriteData = rewriteResult.data as { revisionId: string };
    expect(rewriteData.revisionId).toBeTruthy();

    // LLM was called
    expect(mockLLM.getCallCount()).toBe(1);

    // Revision is pending
    const histResult = await plugin.executeTool('get_revision_history', {
      documentId: docId,
      sectionId,
    });
    expect((histResult.data as { totalCount: number }).totalCount).toBe(1);
  });

  it('should run the EditChapterSkill end to end', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');

    // Load doc first
    const loadResult = await plugin.executeTool('load_document', { content, title: 'HS', format: 'markdown' });
    const docId = (loadResult.data as { documentId: string }).documentId;

    // Use EditChapterSkill
    const result = await plugin.executeSkill('EditChapterSkill', {
      documentId: docId,
      parameters: {
        title: 'Macronutrients',
        instructions: 'Rewrite for medical professionals',
      },
    });

    expect(result.success).toBe(true);
    expect(result.results.revisionId).toBeTruthy();
    expect(result.toolsUsed).toContain('get_section');
    expect(result.toolsUsed).toContain('rewrite_section');
  });
});
