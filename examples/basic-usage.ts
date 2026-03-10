/**
 * Basic usage example — load a document, map it, edit a section, merge, export.
 *
 * Run with:
 *   npx ts-node examples/basic-usage.ts
 */

import { DocumentCoworkerPlugin } from '../src';
import { MockLLMProvider } from '../src/llm/mock-provider';

async function main() {
  // Create a mock LLM for demonstration
  const mockLLM = new MockLLMProvider();
  mockLLM.setDefaultResponse(
    'The cardiovascular system plays a pivotal role in maintaining homeostasis. ' +
    'Regular aerobic exercise has been demonstrated to improve cardiac output, ' +
    'reduce systemic vascular resistance, and enhance endothelial function [REFERENCE NEEDED]. ' +
    'Current evidence supports a minimum of 150 minutes per week of moderate-intensity activity.'
  );

  const plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });

  // ── Step 1: Load a document ──────────────────────────────────
  const markdown = `# Health Guide

## Chapter 1: Exercise

Regular exercise is good for your heart. You should try to exercise for about 30 minutes a day.
Walking, jogging, and swimming are all great choices.

## Chapter 2: Nutrition

Eating well is important. Make sure to eat lots of fruits and vegetables.
Protein helps build muscle. Don't eat too much sugar.

## Chapter 3: Sleep

Getting enough sleep is critical. Most adults need 7-9 hours per night.
Poor sleep can lead to weight gain and reduced immune function.
`;

  console.log('Loading document...');
  const loadResult = await plugin.executeTool('load_document', {
    content: markdown,
    title: 'Health Guide',
    format: 'markdown',
  });
  const docId = (loadResult.data as any).documentId;
  console.log(`Document loaded: ${docId}`);

  // ── Step 2: Map structure ────────────────────────────────────
  console.log('\nMapping document structure...');
  const mapResult = await plugin.executeTool('map_document_structure', { documentId: docId });
  console.log((mapResult.data as any).outline);

  // ── Step 3: List all sections ────────────────────────────────
  const listResult = await plugin.executeTool('list_sections', { documentId: docId });
  console.log(`\nFound ${(listResult.data as any).totalCount} sections.`);

  // ── Step 4: Get and rewrite a section ────────────────────────
  const sectionResult = await plugin.executeTool('get_section', {
    documentId: docId,
    title: 'Exercise',
  });
  const sectionId = (sectionResult.data as any).id;
  console.log(`\nRewriting section "${(sectionResult.data as any).title}"...`);

  const rewriteResult = await plugin.executeTool('rewrite_section', {
    documentId: docId,
    sectionId,
    instructions: 'Make this more scientific and evidence-based. Add reference placeholders.',
  });
  const revisionId = (rewriteResult.data as any).revisionId;
  console.log(`Revision created: ${revisionId}`);

  // ── Step 5: Compare original vs revision ─────────────────────
  const compareResult = await plugin.executeTool('compare_original_vs_revision', { revisionId });
  console.log('\nDiff:\n' + (compareResult.data as any).diff);

  // ── Step 6: Approve and merge ────────────────────────────────
  await plugin.executeTool('approve_revision', { revisionId });
  console.log('\nRevision approved.');

  const mergeResult = await plugin.executeTool('merge_revision', {
    documentId: docId,
    revisionId,
  });
  console.log(`Merge result: ${(mergeResult.data as any).success ? 'SUCCESS' : 'FAILED'}`);

  // ── Step 7: Export ───────────────────────────────────────────
  const exportResult = await plugin.executeTool('export_document', {
    documentId: docId,
    format: 'markdown',
    includeMetadata: true,
    includeToc: true,
  });
  console.log('\nExported document:\n');
  console.log((exportResult.data as any).content.substring(0, 500) + '...');
}

main().catch(console.error);
