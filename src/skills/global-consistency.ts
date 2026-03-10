/**
 * GlobalConsistencyPassSkill — Runs a comprehensive consistency check
 * across the entire document or changed sections.
 */

import { Skill, SkillInput, SkillOutput, SkillContext } from '../types/skill';

export const GlobalConsistencyPassSkill: Skill = {
  name: 'GlobalConsistencyPassSkill',
  description: 'Run a global consistency check across the document, identifying terminology, tone, numbering, and content issues.',
  requiredTools: ['run_global_consistency_check', 'get_revision_history'],

  async execute(input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const toolsUsed: string[] = [];
    const { documentId } = input;
    const { onlyChangedSections } = input.parameters;

    let sectionIds: string | undefined;

    // If requested, check only sections that have revisions
    if (onlyChangedSections) {
      context.log('Identifying changed sections...');
      const historyResult = await context.executeTool('get_revision_history', {
        documentId,
      });
      toolsUsed.push('get_revision_history');

      if (historyResult.success) {
        const revisions = (historyResult.data as { revisions: { sectionId: string }[] })?.revisions ?? [];
        const uniqueSectionIds = [...new Set(revisions.map(r => r.sectionId))];
        if (uniqueSectionIds.length > 0) {
          sectionIds = uniqueSectionIds.join(',');
        }
      }
    }

    // Run consistency check
    context.log('Running consistency check...');
    const checkResult = await context.executeTool('run_global_consistency_check', {
      documentId,
      sectionIds,
    });
    toolsUsed.push('run_global_consistency_check');

    if (!checkResult.success) {
      return { success: false, summary: 'Consistency check failed', results: {}, toolsUsed, error: checkResult.error };
    }

    const report = checkResult.data as {
      totalIssues: number;
      issuesByType: Record<string, number>;
      issuesBySeverity: Record<string, number>;
      issues: unknown[];
    };

    const highCount = report.issuesBySeverity?.high ?? 0;
    const medCount = report.issuesBySeverity?.medium ?? 0;

    return {
      success: true,
      summary: `Consistency check complete: ${report.totalIssues} issue(s) found (${highCount} high, ${medCount} medium).`,
      results: report,
      toolsUsed,
    };
  },
};
