/**
 * Document Coworker — Agentic document collaboration for large documents.
 * Main entry point and public API.
 */

// Plugin
export { DocumentCoworkerPlugin, PluginConfig } from './plugin';

// Types
export * from './types';

// Core
export { DocumentModel } from './core/document-model';
export { StructureMapper, StructureMap, FlatIndexEntry, ChapterSummary } from './core/structure-mapper';
export { DocumentChunker } from './core/chunker';
export { RetrievalEngine, SemanticProvider, InMemorySemanticProvider } from './core/retrieval';
export { RevisionStore } from './core/revision-store';
export { MergeEngine } from './core/merge-engine';
export { ConsistencyChecker, ConsistencyIssue, ConsistencyReport } from './core/consistency-checker';
export { DocumentExporter, ExportFormat, ExportOptions, ExportResult } from './core/exporter';

// Parsers
export { MarkdownParser } from './parsers/markdown-parser';
export { PlainTextParser } from './parsers/plaintext-parser';
export { DocxParser } from './parsers/docx-parser';
export { PdfParser } from './parsers/pdf-parser';

// LLM
export { LLMProvider, LLMMessage, LLMResponse, LLMCompletionOptions } from './llm/provider';
export { OpenAICompatibleProvider, OpenAICompatibleConfig } from './llm/openai-compatible';
export { MockLLMProvider } from './llm/mock-provider';

// Tools
export { ToolRegistry } from './tools/registry';
export { createAllTools, ToolDependencies } from './tools/definitions';

// Skills
export { SkillRegistry } from './skills/registry';
export { getAllSkills } from './skills';
export { DocumentMapSkill } from './skills/document-map';
export { EditChapterSkill } from './skills/edit-chapter';
export { AdaptChapterForAudienceSkill } from './skills/adapt-for-audience';
export { ScientificToneUpgradeSkill } from './skills/scientific-tone';
export { SectionReviewSkill } from './skills/section-review';
export { GlobalConsistencyPassSkill } from './skills/global-consistency';
export { MergeApprovedChangesSkill } from './skills/merge-approved';

// Utils
export { computeDiff, formatDiffAsText, computeChangePercentage } from './utils/diff';
export { estimateTokens, countWords, truncateToTokens } from './utils/token-counter';
export { generateDocumentId, generateNodeId, generateRevisionId } from './utils/id-generator';
