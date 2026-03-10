/**
 * MergeApprovedChangesSkill — Merges all approved revisions and exports the final document.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const MergeApprovedChangesSkill: Skill = {
  name: 'MergeApprovedChangesSkill',
  description: 'Merge all approved revisions into the master document and optionally export the result.',
  requiredTools: ['merge_revision', 'export_document', 'get_revision_history'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { exportFormat } = input.parameters;

    // Check what we're about to merge
    context.log('Checking approved revisions...');
    const historyResult = await context.executeTool('get_revision_history', {
      documentId,
      status: 'approved',
    });
    toolsUsed.push('get_revision_history');

    const approvedCount = (historyResult.data as { totalCount: number })?.totalCount ?? 0;
    if (approvedCount === 0) {
      return {
        success: true,
        summary: 'No approved revisions to merge.',
        results: { mergedCount: 0 },
        toolsUsed,
      };
    }

    // Merge all approved
    context.log(`Merging ${approvedCount} approved revision(s)...`);
    const mergeResult = await context.executeTool('merge_revision', {
      documentId,
      revisionId: 'all',
    });
    toolsUsed.push('merge_revision');

    const mergeData = mergeResult.data as {
      success: boolean;
      mergedSectionIds: string[];
      conflicts: { reason: string }[];
    };

    // Optionally export
    let exportData: Record<string, unknown> | undefined;
    if (exportFormat && mergeData.success) {
      context.log(`Exporting document as ${exportFormat}...`);
      const exportResult = await context.executeTool('export_document', {
        documentId,
        format: exportFormat,
        includeMetadata: true,
        includeToc: true,
      });
      toolsUsed.push('export_document');

      if (exportResult.success) {
        exportData = exportResult.data as Record<string, unknown>;
      }
    }

    const conflicts = mergeData.conflicts ?? [];

    return {
      success: mergeData.success,
      summary: mergeData.success
        ? `Successfully merged ${mergeData.mergedSectionIds.length} section(s).${exportData ? ' Document exported.' : ''}`
        : `Merge partially failed: ${conflicts.length} conflict(s).`,
      results: {
        mergedSections: mergeData.mergedSectionIds,
        mergedCount: mergeData.mergedSectionIds?.length ?? 0,
        conflicts,
        export: exportData,
      },
      toolsUsed,
    };
  },
};
