/**
 * Skill registry — manages registration and execution of higher-level workflow skills.
 */

import { Skill, SkillInput, SkillOutput, SkillContext, SkillRegistry as ISkillRegistry } from '../types/skill';

export class SkillRegistry implements ISkillRegistry {
  private skills: Map<string, Skill> = new Map();

  register(skill: Skill): void {
    if (this.skills.has(skill.name)) {
      throw new Error(`Skill "${skill.name}" is already registered`);
    }
    this.skills.set(skill.name, skill);
  }

  get(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  list(): { name: string; description: string }[] {
    return Array.from(this.skills.values()).map(s => ({
      name: s.name,
      description: s.description,
    }));
  }

  async execute(name: string, input: SkillInput, context: SkillContext): Promise<SkillOutput> {
    const skill = this.skills.get(name);
    if (!skill) {
      return {
        success: false,
        summary: `Skill "${name}" not found`,
        results: {},
        toolsUsed: [],
        error: `Skill "${name}" not found`,
      };
    }

    try {
      return await skill.execute(input, context);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        summary: `Skill "${name}" failed`,
        results: {},
        toolsUsed: [],
        error: message,
      };
    }
  }
}
