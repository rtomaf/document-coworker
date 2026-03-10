import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentCoworkerPlugin } from '../../src/plugin';
import { MockLLMProvider } from '../../src/llm/mock-provider';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('Approval Flow (Integration)', () => {
  let plugin: DocumentCoworkerPlugin;
  let mockLLM: MockLLMProvider;
  let docId: string;
  let sectionId: string;

  beforeEach(async () => {
    mockLLM = new MockLLMProvider();
    mockLLM.setDefaultResponse('Improved scientific content with better terminology.');
    plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });
    resetIdCounter();

    // Load fixture
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-course.md'), 'utf-8');
    const loadResult = await plugin.executeTool('load_document', { content, title: 'HS', format: 'markdown' });
    docId = (loadResult.data as { documentId: string }).documentId;

    const sectionResult = await plugin.executeTool('get_section', { documentId: docId, title: 'Macronutrients' });
    sectionId = (sectionResult.data as { id: string }).id;
  });

  it('should complete the full approve→merge flow', async () => {
    // Create revision
    const rewriteResult = await plugin.executeTool('rewrite_section', {
      documentId: docId,
      sectionId,
      instructions: 'More scientific',
    });
    const revisionId = (rewriteResult.data as { revisionId: string }).revisionId;

    // Compare
    const compareResult = await plugin.executeTool('compare_original_vs_revision', { revisionId });
    expect(compareResult.success).toBe(true);
    expect((compareResult.data as { diff: string }).diff).toBeTruthy();

    // Approve
    const approveResult = await plugin.executeTool('approve_revision', { revisionId });
    expect(approveResult.success).toBe(true);

    // Merge
    const mergeResult = await plugin.executeTool('merge_revision', {
      documentId: docId,
      revisionId,
    });
    expect(mergeResult.success).toBe(true);

    // Verify section content was updated
    const sectionResult = await plugin.executeTool('get_section', { documentId: docId, sectionId });
    expect((sectionResult.data as { content: string }).content).toBe('Improved scientific content with better terminology.');
  });

  it('should complete the reject flow', async () => {
    const rewriteResult = await plugin.executeTool('rewrite_section', {
      documentId: docId,
      sectionId,
      instructions: 'Bad rewrite',
    });
    const revisionId = (rewriteResult.data as { revisionId: string }).revisionId;

    // Reject
    const rejectResult = await plugin.executeTool('reject_revision', {
      revisionId,
      reason: 'Too informal',
    });
    expect(rejectResult.success).toBe(true);

    // Verify original content is preserved
    const sectionResult = await plugin.executeTool('get_section', { documentId: docId, sectionId });
    const content = (sectionResult.data as { content: string }).content;
    expect(content).not.toBe('Improved scientific content with better terminology.');
  });

  it('should merge all approved revisions at once', async () => {
    // Create two revisions for different sections
    const sec2Result = await plugin.executeTool('get_section', { documentId: docId, title: 'Cardiovascular Exercise' });
    const sec2Id = (sec2Result.data as { id: string }).id;

    const rev1 = await plugin.executeTool('rewrite_section', {
      documentId: docId, sectionId, instructions: 'Improve',
    });
    const rev2 = await plugin.executeTool('rewrite_section', {
      documentId: docId, sectionId: sec2Id, instructions: 'Improve',
    });

    const revId1 = (rev1.data as { revisionId: string }).revisionId;
    const revId2 = (rev2.data as { revisionId: string }).revisionId;

    await plugin.executeTool('approve_revision', { revisionId: revId1 });
    await plugin.executeTool('approve_revision', { revisionId: revId2 });

    // Merge all
    const mergeResult = await plugin.executeTool('merge_revision', {
      documentId: docId,
      revisionId: 'all',
    });

    expect(mergeResult.success).toBe(true);
    const data = mergeResult.data as { mergedSectionIds: string[] };
    expect(data.mergedSectionIds.length).toBe(2);
  });
});
