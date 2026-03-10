/**
 * Skill interface types for orchestrating multi-tool workflows.
 */

export interface SkillInput {
  documentId: string;
  parameters: Record<string, unknown>;
}

export interface SkillOutput {
  success: boolean;
  summary: string;
  results: Record<string, unknown>;
  toolsUsed: string[];
  error?: string;
}

export interface Skill {
  name: string;
  description: string;
  requiredTools: string[];
  execute(input: SkillInput, context: SkillContext): Promise<SkillOutput>;
}

export interface SkillContext {
  executeTool(name: string, params: Record<string, unknown>): Promise<import('./tool').ToolResult>;
  getDocumentState(): import('./document').Document | null;
  log(message: string): void;
}

export interface SkillRegistry {
  register(skill: Skill): void;
  get(name: string): Skill | undefined;
  list(): { name: string; description: string }[];
  execute(name: string, input: SkillInput, context: SkillContext): Promise<SkillOutput>;
}
