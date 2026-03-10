/**
 * DocumentMapSkill — Loads a document and returns its full structure map.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const DocumentMapSkill: Skill = {
  name: 'DocumentMapSkill',
  description: 'Load a document and map its complete structure, listing all chapters, sections, and subsections.',
  requiredTools: ['load_document', 'map_document_structure', 'list_sections'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];

    // If we already have a documentId, skip loading
    let documentId = input.documentId;

    if (input.parameters.content && input.parameters.title) {
      context.log('Loading document...');
      const loadResult = await context.executeTool('load_document', {
        content: input.parameters.content,
        title: input.parameters.title,
        format: input.parameters.format ?? 'markdown',
      });
      toolsUsed.push('load_document');

      if (!loadResult.success) {
        return { success: false, summary: 'Failed to load document', results: {}, toolsUsed, error: loadResult.error };
      }
      documentId = (loadResult.data as { documentId: string }).documentId;
    }

    // Map structure
    context.log('Mapping document structure...');
    const mapResult = await context.executeTool('map_document_structure', { documentId });
    toolsUsed.push('map_document_structure');

    if (!mapResult.success) {
      return { success: false, summary: 'Failed to map structure', results: {}, toolsUsed, error: mapResult.error };
    }

    // List all sections
    context.log('Listing all sections...');
    const listResult = await context.executeTool('list_sections', { documentId });
    toolsUsed.push('list_sections');

    const data = mapResult.data as { outline: string; structure: Record<string, unknown> };

    return {
      success: true,
      summary: `Document mapped successfully. Found ${(listResult.data as { totalCount: number })?.totalCount ?? 0} sections.`,
      results: {
        documentId,
        outline: data.outline,
        structure: data.structure,
        sections: (listResult.data as { sections: unknown[] })?.sections ?? [],
      },
      toolsUsed,
    };
  },
};
