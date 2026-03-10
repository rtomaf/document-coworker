/**
 * SectionReviewSkill — Reviews a section and suggests improvements.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const SectionReviewSkill: Skill = {
  name: 'SectionReviewSkill',
  description: 'Review a section for quality, clarity, and completeness, providing specific improvement suggestions.',
  requiredTools: ['get_section', 'suggest_improvements'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { sectionId, numbering, title, focusAreas } = input.parameters;

    // Resolve section
    const sectionResult = await context.executeTool('get_section', {
      documentId, sectionId, numbering, title, includeChildren: true,
    });
    toolsUsed.push('get_section');

    if (!sectionResult.success) {
      return { success: false, summary: 'Section not found', results: {}, toolsUsed, error: sectionResult.error };
    }

    const sectionData = sectionResult.data as { id: string; title: string; wordCount: number };

    // Get suggestions
    context.log(`Reviewing section "${sectionData.title}"...`);
    const suggestResult = await context.executeTool('suggest_improvements', {
      documentId,
      sectionId: sectionData.id,
      focusAreas: focusAreas as string | undefined,
    });
    toolsUsed.push('suggest_improvements');

    if (!suggestResult.success) {
      return { success: false, summary: 'Review failed', results: {}, toolsUsed, error: suggestResult.error };
    }

    const suggestData = suggestResult.data as { suggestions: string };

    return {
      success: true,
      summary: `Review complete for "${sectionData.title}" (${sectionData.wordCount} words).`,
      results: {
        sectionId: sectionData.id,
        sectionTitle: sectionData.title,
        wordCount: sectionData.wordCount,
        suggestions: suggestData.suggestions,
      },
      toolsUsed,
    };
  },
};
