import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentCoworkerPlugin } from '../../src/plugin';
import { MockLLMProvider } from '../../src/llm/mock-provider';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('Export Flow (Integration)', () => {
  let plugin: DocumentCoworkerPlugin;
  let docId: string;

  beforeEach(async () => {
    const mockLLM = new MockLLMProvider();
    mockLLM.setDefaultResponse('Upgraded scientific content.');
    plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });
    resetIdCounter();

    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const loadResult = await plugin.executeTool('load_document', { content, title: 'Health Science', format: 'markdown' });
    docId = (loadResult.data as { documentId: string }).documentId;
  });

  it('should export as markdown with metadata and TOC', async () => {
    const result = await plugin.executeTool('export_document', {
      documentId: docId,
      format: 'markdown',
      includeMetadata: true,
      includeToc: true,
    });

    expect(result.success).toBe(true);
    const data = result.data as { content: string; filename: string; mimeType: string };
    expect(data.content).toContain('title: Health Science');
    expect(data.content).toContain('Table of Contents');
    expect(data.mimeType).toBe('text/markdown');
  });

  it('should export as JSON with complete document', async () => {
    const result = await plugin.executeTool('export_document', {
      documentId: docId,
      format: 'json',
      includeMetadata: true,
    });

    expect(result.success).toBe(true);
    const data = result.data as { content: string };
    const parsed = JSON.parse(data.content);
    expect(parsed.document.metadata.title).toBe('Health Science');
    expect(Object.keys(parsed.document.nodes).length).toBeGreaterThan(5);
  });

  it('should run MergeApprovedChangesSkill with export', async () => {
    // Create and approve a revision
    const sectionResult = await plugin.executeTool('get_section', { documentId: docId, title: 'Macronutrients' });
    const sectionId = (sectionResult.data as { id: string }).id;

    const rewriteResult = await plugin.executeTool('rewrite_section', {
      documentId: docId, sectionId, instructions: 'Improve',
    });
    const revisionId = (rewriteResult.data as { revisionId: string }).revisionId;
    await plugin.executeTool('approve_revision', { revisionId });

    // Run merge + export skill
    const result = await plugin.executeSkill('MergeApprovedChangesSkill', {
      documentId: docId,
      parameters: { exportFormat: 'markdown' },
    });

    expect(result.success).toBe(true);
    expect(result.summary).toContain('merged');
    expect(result.results.export).toBeDefined();
    expect(result.toolsUsed).toContain('merge_revision');
    expect(result.toolsUsed).toContain('export_document');
  });

  it('should export diff report after revisions', async () => {
    const sectionResult = await plugin.executeTool('get_section', { documentId: docId, title: 'Macronutrients' });
    const sectionId = (sectionResult.data as { id: string }).id;

    await plugin.executeTool('rewrite_section', {
      documentId: docId, sectionId, instructions: 'Improve',
    });

    const result = await plugin.executeTool('export_document', {
      documentId: docId,
      format: 'diff',
    });

    expect(result.success).toBe(true);
    const data = result.data as { content: string };
    expect(data.content).toContain('Revision Diff Report');
  });

  it('should export DOCX intermediate', async () => {
    const result = await plugin.executeTool('export_document', {
      documentId: docId,
      format: 'docx_intermediate',
    });

    expect(result.success).toBe(true);
    const data = result.data as { content: string };
    const parsed = JSON.parse(data.content);
    expect(parsed.sections.length).toBeGreaterThan(0);
    expect(parsed.sections[0].style).toBeTruthy();
  });
});
