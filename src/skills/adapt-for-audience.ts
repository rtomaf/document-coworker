/**
 * AdaptChapterForAudienceSkill — Adapts a chapter/section for a different target audience.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const AdaptChapterForAudienceSkill: Skill = {
  name: 'AdaptChapterForAudienceSkill',
  description: 'Adapt a chapter or section for a specific target audience (e.g., medical professionals, executives, general public).',
  requiredTools: ['get_section', 'adapt_section_for_audience'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { sectionId, numbering, title, targetAudience, currentAudience, additionalInstructions } = input.parameters;

    if (!targetAudience) {
      return { success: false, summary: 'Missing required parameter: targetAudience', results: {}, toolsUsed };
    }

    // Resolve section
    context.log('Retrieving target section...');
    const sectionResult = await context.executeTool('get_section', {
      documentId,
      sectionId, numbering, title,
      includeChildren: false,
    });
    toolsUsed.push('get_section');

    if (!sectionResult.success) {
      return { success: false, summary: 'Section not found', results: {}, toolsUsed, error: sectionResult.error };
    }

    const sectionData = sectionResult.data as { id: string; title: string };

    // Adapt
    context.log(`Adapting "${sectionData.title}" for ${targetAudience} audience...`);
    const adaptResult = await context.executeTool('adapt_section_for_audience', {
      documentId,
      sectionId: sectionData.id,
      targetAudience,
      currentAudience: currentAudience ?? 'general',
      additionalInstructions,
    });
    toolsUsed.push('adapt_section_for_audience');

    if (!adaptResult.success) {
      return { success: false, summary: 'Adaptation failed', results: {}, toolsUsed, error: adaptResult.error };
    }

    const adaptData = adaptResult.data as {
      revisionId: string;
      sectionTitle: string;
      targetAudience: string;
      wordCountBefore: number;
      wordCountAfter: number;
      changePercentage: number;
    };

    return {
      success: true,
      summary: `Section "${adaptData.sectionTitle}" adapted for ${adaptData.targetAudience} (${adaptData.changePercentage}% changed). Revision ${adaptData.revisionId} pending approval.`,
      results: adaptData,
      toolsUsed,
    };
  },
};
