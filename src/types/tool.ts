/**
 * Tool interface types for the plugin tools layer.
 */

export interface ToolParameter {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  required: boolean;
  default?: unknown;
  enum?: string[];
  items?: { type: string };
  properties?: Record<string, Omit<ToolParameter, 'name'>>;
}

export interface ToolSchema {
  name: string;
  description: string;
  parameters: ToolParameter[];
}

export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface Tool {
  schema: ToolSchema;
  execute(params: Record<string, unknown>): Promise<ToolResult>;
}

export interface ToolRegistry {
  register(tool: Tool): void;
  get(name: string): Tool | undefined;
  list(): ToolSchema[];
  execute(name: string, params: Record<string, unknown>): Promise<ToolResult>;
}
