/**
 * ScientificToneUpgradeSkill — Upgrades a section to scientific/academic tone.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const ScientificToneUpgradeSkill: Skill = {
  name: 'ScientificToneUpgradeSkill',
  description: 'Upgrade a section to a more scientific, evidence-based, and academically rigorous tone while keeping it readable.',
  requiredTools: ['get_section', 'rewrite_section'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { sectionId, numbering, title } = input.parameters;

    // Resolve section
    const sectionResult = await context.executeTool('get_section', {
      documentId, sectionId, numbering, title, includeChildren: false,
    });
    toolsUsed.push('get_section');

    if (!sectionResult.success) {
      return { success: false, summary: 'Section not found', results: {}, toolsUsed, error: sectionResult.error };
    }

    const sectionData = sectionResult.data as { id: string; title: string };

    const instructions = `Upgrade this section to a scientific/academic tone:
1. Use precise, evidence-based language
2. Replace informal phrasing with formal academic equivalents
3. Add hedging language where claims lack citations (e.g., "research suggests", "evidence indicates")
4. Insert [REFERENCE NEEDED] placeholders where scientific citations would be expected
5. Maintain readability — avoid unnecessary jargon
6. Preserve all factual claims; do not invent new data or statistics
7. Use passive voice sparingly and only where appropriate for scientific writing
8. Keep the original structure and paragraph organization`;

    context.log(`Upgrading "${sectionData.title}" to scientific tone...`);
    const rewriteResult = await context.executeTool('rewrite_section', {
      documentId,
      sectionId: sectionData.id,
      instructions,
      preserveStructure: true,
      preserveNumbering: true,
    });
    toolsUsed.push('rewrite_section');

    if (!rewriteResult.success) {
      return { success: false, summary: 'Scientific tone upgrade failed', results: {}, toolsUsed, error: rewriteResult.error };
    }

    const data = rewriteResult.data as Record<string, unknown>;

    return {
      success: true,
      summary: `Section "${sectionData.title}" upgraded to scientific tone. Revision ${data.revisionId} pending approval.`,
      results: data,
      toolsUsed,
    };
  },
};
