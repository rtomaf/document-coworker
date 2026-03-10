import { describe, it, expect, beforeEach } from 'vitest';
import { DocumentCoworkerPlugin } from '../../src/plugin';
import { MockLLMProvider } from '../../src/llm/mock-provider';
import { resetIdCounter } from '../../src/utils/id-generator';
import fs from 'fs';
import path from 'path';

describe('Consistency Flow (Integration)', () => {
  let plugin: DocumentCoworkerPlugin;

  beforeEach(() => {
    const mockLLM = new MockLLMProvider();
    plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });
    resetIdCounter();
  });

  it('should run a global consistency check on the book fixture', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-book.md'), 'utf-8');

    const loadResult = await plugin.executeTool('load_document', { content, title: 'Leadership Book', format: 'markdown' });
    const docId = (loadResult.data as { documentId: string }).documentId;

    // Set a formal style guide
    plugin.model.setStyleGuide(docId, {
      formality: 'formal',
      toneDescription: 'Professional and formal',
      rules: [],
    });

    const checkResult = await plugin.executeTool('run_global_consistency_check', { documentId: docId });
    expect(checkResult.success).toBe(true);

    const report = checkResult.data as {
      totalIssues: number;
      issues: { type: string; description: string }[];
    };

    // The book fixture has contractions (don't, can't) which should be flagged in formal mode
    const styleIssues = report.issues.filter(i => i.type === 'style_violation');
    expect(styleIssues.length).toBeGreaterThan(0);
  });

  it('should run GlobalConsistencyPassSkill', async () => {
    const content = fs.readFileSync(path.join(__dirname, '../fixtures/sample-book.md'), 'utf-8');

    const loadResult = await plugin.executeTool('load_document', { content, title: 'Leadership', format: 'markdown' });
    const docId = (loadResult.data as { documentId: string }).documentId;

    const result = await plugin.executeSkill('GlobalConsistencyPassSkill', {
      documentId: docId,
      parameters: {},
    });

    expect(result.success).toBe(true);
    expect(result.summary).toContain('Consistency check complete');
    expect(result.toolsUsed).toContain('run_global_consistency_check');
  });
});
