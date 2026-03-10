/**
 * EditChapterSkill — Focused editing of a specific chapter/section.
 * Loads minimal context, performs the rewrite, and stores a revision for approval.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const EditChapterSkill: Skill = {
  name: 'EditChapterSkill',
  description: 'Edit a specific chapter or section with custom instructions. Loads only the target section plus minimal context to stay within token limits.',
  requiredTools: ['get_section', 'get_neighboring_context', 'rewrite_section'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { sectionId, numbering, title, instructions } = input.parameters;

    if (!instructions) {
      return { success: false, summary: 'Missing required parameter: instructions', results: {}, toolsUsed };
    }

    // Resolve section
    context.log('Retrieving target section...');
    const sectionResult = await context.executeTool('get_section', {
      documentId,
      sectionId: sectionId as string | undefined,
      numbering: numbering as string | undefined,
      title: title as string | undefined,
      includeChildren: false,
    });
    toolsUsed.push('get_section');

    if (!sectionResult.success) {
      return { success: false, summary: 'Section not found', results: {}, toolsUsed, error: sectionResult.error };
    }

    const sectionData = sectionResult.data as { id: string; title: string; content: string; wordCount: number };

    // Get context
    context.log('Loading neighboring context...');
    const ctxResult = await context.executeTool('get_neighboring_context', {
      documentId,
      sectionId: sectionData.id,
    });
    toolsUsed.push('get_neighboring_context');

    // Perform rewrite
    context.log(`Rewriting section "${sectionData.title}"...`);
    const rewriteResult = await context.executeTool('rewrite_section', {
      documentId,
      sectionId: sectionData.id,
      instructions: instructions as string,
      preserveStructure: input.parameters.preserveStructure ?? true,
      preserveNumbering: input.parameters.preserveNumbering ?? true,
    });
    toolsUsed.push('rewrite_section');

    if (!rewriteResult.success) {
      return { success: false, summary: 'Rewrite failed', results: {}, toolsUsed, error: rewriteResult.error };
    }

    const rewriteData = rewriteResult.data as {
      revisionId: string;
      sectionTitle: string;
      wordCountBefore: number;
      wordCountAfter: number;
      changePercentage: number;
      rationale?: string;
    };

    return {
      success: true,
      summary: `Section "${rewriteData.sectionTitle}" rewritten (${rewriteData.changePercentage}% changed). Revision ${rewriteData.revisionId} created for approval.`,
      results: {
        revisionId: rewriteData.revisionId,
        sectionId: sectionData.id,
        sectionTitle: rewriteData.sectionTitle,
        wordCountBefore: rewriteData.wordCountBefore,
        wordCountAfter: rewriteData.wordCountAfter,
        changePercentage: rewriteData.changePercentage,
        rationale: rewriteData.rationale,
      },
      toolsUsed,
    };
  },
};
