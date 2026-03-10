/**
 * DocumentCoworker plugin — main registration and orchestration layer.
 * Wires together all components: document model, tools, skills, LLM provider.
 */

import { DocumentModel } from './core/document-model';
import { StructureMapper } from './core/structure-mapper';
import { DocumentChunker } from './core/chunker';
import { RetrievalEngine, SemanticProvider } from './core/retrieval';
import { RevisionStore } from './core/revision-store';
import { MergeEngine } from './core/merge-engine';
import { ConsistencyChecker } from './core/consistency-checker';
import { DocumentExporter } from './core/exporter';
import { ToolRegistry } from './tools/registry';
import { createAllTools, ToolDependencies } from './tools/definitions';
import { SkillRegistry } from './skills/registry';
import { getAllSkills } from './skills/index';
import { LLMProvider } from './llm/provider';
import { MockLLMProvider } from './llm/mock-provider';
import { ToolResult } from './types/tool';
import { SkillInput, SkillOutput, SkillContext } from './types/skill';
import { Document } from './types/document';

export interface PluginConfig {
  llmProvider?: LLMProvider;
  semanticProvider?: SemanticProvider;
}

export class DocumentCoworkerPlugin {
  readonly name = 'DocumentCoworker';
  readonly version = '1.0.0';
  readonly description = 'Agentic document collaboration for large documents — section-aware editing, consistency checking, and revision management.';

  // Core components
  readonly model: DocumentModel;
  readonly structureMapper: StructureMapper;
  readonly chunker: DocumentChunker;
  readonly retrieval: RetrievalEngine;
  readonly revisionStore: RevisionStore;
  readonly mergeEngine: MergeEngine;
  readonly consistencyChecker: ConsistencyChecker;
  readonly exporter: DocumentExporter;

  // Registries
  readonly tools: ToolRegistry;
  readonly skills: SkillRegistry;

  // LLM
  readonly llmProvider: LLMProvider;

  private logs: string[] = [];

  constructor(config?: PluginConfig) {
    // Initialize core
    this.model = new DocumentModel();
    this.structureMapper = new StructureMapper(this.model);
    this.chunker = new DocumentChunker(this.model);
    this.revisionStore = new RevisionStore();
    this.mergeEngine = new MergeEngine(this.model, this.revisionStore);
    this.consistencyChecker = new ConsistencyChecker(this.model);
    this.exporter = new DocumentExporter(this.model, this.revisionStore);

    // LLM provider
    this.llmProvider = config?.llmProvider ?? new MockLLMProvider();

    // Retrieval (with optional semantic provider)
    this.retrieval = new RetrievalEngine(this.model, config?.semanticProvider);

    // Register tools
    this.tools = new ToolRegistry();
    const deps: ToolDependencies = {
      model: this.model,
      structureMapper: this.structureMapper,
      chunker: this.chunker,
      retrieval: this.retrieval,
      revisionStore: this.revisionStore,
      mergeEngine: this.mergeEngine,
      consistencyChecker: this.consistencyChecker,
      exporter: this.exporter,
      llmProvider: this.llmProvider,
    };

    for (const tool of createAllTools(deps)) {
      this.tools.register(tool);
    }

    // Register skills
    this.skills = new SkillRegistry();
    for (const skill of getAllSkills()) {
      this.skills.register(skill);
    }
  }

  // ─── High-level API ─────────────────────────────────────────────────

  async executeTool(name: string, params: Record<string, unknown>): Promise<ToolResult> {
    return this.tools.execute(name, params);
  }

  async executeSkill(name: string, input: SkillInput): Promise<SkillOutput> {
    const ctx = this.createSkillContext();
    return this.skills.execute(name, input, ctx);
  }

  listTools(): { name: string; description: string }[] {
    return this.tools.list().map(s => ({ name: s.name, description: s.description }));
  }

  listSkills(): { name: string; description: string }[] {
    return this.skills.list();
  }

  getDocument(documentId: string): Document | null {
    return this.model.getDocument(documentId);
  }

  getLogs(): string[] {
    return [...this.logs];
  }

  clearLogs(): void {
    this.logs = [];
  }

  // ─── Plugin manifest (for OpenClaw-style registration) ───────────

  getManifest() {
    return {
      name: this.name,
      version: this.version,
      description: this.description,
      tools: this.tools.list(),
      skills: this.skills.list(),
    };
  }

  // ─── Internals ──────────────────────────────────────────────────────

  private createSkillContext(): SkillContext {
    return {
      executeTool: (name: string, params: Record<string, unknown>) => {
        return this.tools.execute(name, params);
      },
      getDocumentState: () => {
        const docs = this.model.listDocuments();
        if (docs.length === 0) return null;
        return this.model.getDocument(docs[0].id);
      },
      log: (message: string) => {
        this.logs.push(`[${new Date().toISOString()}] ${message}`);
      },
    };
  }
}
