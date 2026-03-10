/**
 * Tool registry — manages registration, lookup, and execution of all tools.
 */

import { Tool, ToolSchema, ToolResult, ToolRegistry as IToolRegistry } from '../types/tool';

export class ToolRegistry implements IToolRegistry {
  private tools: Map<string, Tool> = new Map();

  register(tool: Tool): void {
    if (this.tools.has(tool.schema.name)) {
      throw new Error(`Tool "${tool.schema.name}" is already registered`);
    }
    this.tools.set(tool.schema.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  list(): ToolSchema[] {
    return Array.from(this.tools.values()).map(t => t.schema);
  }

  async execute(name: string, params: Record<string, unknown>): Promise<ToolResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { success: false, error: `Tool "${name}" not found` };
    }

    try {
      return await tool.execute(params);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, error: `Tool "${name}" failed: ${message}` };
    }
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  count(): number {
    return this.tools.size;
  }
}
