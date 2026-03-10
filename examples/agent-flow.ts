/**
 * Advanced agent flow example — demonstrates a multi-step agentic editing workflow.
 *
 * This simulates what an AI agent would do when asked:
 * "Load this course, adapt chapter 2 for medical professionals,
 *  run a consistency check, then merge and export."
 */

import { DocumentCoworkerPlugin } from '../src';
import { MockLLMProvider } from '../src/llm/mock-provider';
import fs from 'fs';
import path from 'path';

async function main() {
  const mockLLM = new MockLLMProvider();
  mockLLM.registerResponse('adapt', `
Cardiovascular exercise, commonly referred to as aerobic exercise, is a cornerstone of preventive cardiology.
Systematic engagement in cardiovascular training has been shown to enhance myocardial contractility,
improve left ventricular ejection fraction, and reduce resting heart rate through vagal tone modulation [REFERENCE NEEDED].

Current clinical guidelines from the American College of Cardiology recommend a minimum of
150 minutes per week of moderate-intensity aerobic activity, or 75 minutes of vigorous-intensity activity [REFERENCE NEEDED].
Modalities include brisk ambulation, cycling ergometry, aquatic therapy, and sustained jogging.

Assessment of cardiovascular fitness should include baseline VO2max testing, resting heart rate evaluation,
and blood pressure monitoring. Exercise prescription should be individualized based on patient comorbidities,
current fitness level, and treatment goals.
  `.trim());

  mockLLM.registerResponse('suggest', `
1. **Add specific clinical references**: Several claims about exercise benefits lack citations.
   Add references to ACC/AHA guidelines and systematic reviews.

2. **Include dosing specificity**: The exercise recommendations could be more specific about
   intensity zones (e.g., target heart rate ranges, RPE scales).

3. **Address contraindications**: The section should mention exercise contraindications and
   pre-participation screening requirements for high-risk populations.

4. **Add outcome metrics**: Include specific outcome improvements (e.g., "reduces all-cause mortality by 20-30%").
  `.trim());

  const plugin = new DocumentCoworkerPlugin({ llmProvider: mockLLM });

  // Load the sample course
  const coursePath = path.join(__dirname, '../tests/fixtures/sample-course.md');
  const courseContent = fs.readFileSync(coursePath, 'utf-8');

  console.log('=== Agent Flow: Medical Audience Adaptation ===\n');

  // Step 1: Load and map
  console.log('Step 1: Loading document...');
  const mapResult = await plugin.executeSkill('DocumentMapSkill', {
    documentId: '',
    parameters: {
      content: courseContent,
      title: 'Health Science Course',
      format: 'markdown',
    },
  });
  const docId = mapResult.results.documentId as string;
  console.log(`Document loaded. ${(mapResult.results.sections as any[]).length} sections found.\n`);

  // Step 2: Review the target section first
  console.log('Step 2: Reviewing Chapter 2 (Exercise Physiology)...');
  const reviewResult = await plugin.executeSkill('SectionReviewSkill', {
    documentId: docId,
    parameters: { title: 'Cardiovascular Exercise' },
  });
  console.log(`Review: ${reviewResult.summary}\n`);

  // Step 3: Adapt for medical audience
  console.log('Step 3: Adapting for medical professionals...');
  const adaptResult = await plugin.executeSkill('AdaptChapterForAudienceSkill', {
    documentId: docId,
    parameters: {
      title: 'Cardiovascular Exercise',
      targetAudience: 'medical professionals',
      currentAudience: 'general public',
    },
  });
  console.log(`Adaptation: ${adaptResult.summary}\n`);

  // Step 4: Run consistency check
  console.log('Step 4: Running consistency check...');
  const consistencyResult = await plugin.executeSkill('GlobalConsistencyPassSkill', {
    documentId: docId,
    parameters: { onlyChangedSections: true },
  });
  console.log(`Consistency: ${consistencyResult.summary}\n`);

  // Step 5: Approve the revision
  const revisionId = adaptResult.results.revisionId as string;
  console.log(`Step 5: Approving revision ${revisionId}...`);
  await plugin.executeTool('approve_revision', { revisionId });
  console.log('Approved.\n');

  // Step 6: Merge and export
  console.log('Step 6: Merging and exporting...');
  const mergeResult = await plugin.executeSkill('MergeApprovedChangesSkill', {
    documentId: docId,
    parameters: { exportFormat: 'markdown' },
  });
  console.log(`Merge: ${mergeResult.summary}\n`);

  // Show revision history
  const histResult = await plugin.executeTool('get_revision_history', { documentId: docId });
  const revisions = (histResult.data as any).revisions;
  console.log('=== Revision History ===');
  for (const rev of revisions) {
    console.log(`  ${rev.id}: ${rev.operation} [${rev.status}] (${rev.changePercentage}% changed)`);
  }

  console.log('\n=== Agent Flow Complete ===');
}

main().catch(console.error);
