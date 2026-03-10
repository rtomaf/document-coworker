/**
 * All tool definitions for the Document Coworker plugin.
 * Each tool has a schema, input validation, and execute function.
 */

import { Tool, ToolResult, ToolSchema } from '../types/tool';
import { DocumentModel } from '../core/document-model';
import { StructureMapper } from '../core/structure-mapper';
import { DocumentChunker } from '../core/chunker';
import { RetrievalEngine } from '../core/retrieval';
import { RevisionStore } from '../core/revision-store';
import { MergeEngine } from '../core/merge-engine';
import { ConsistencyChecker } from '../core/consistency-checker';
import { DocumentExporter, ExportFormat } from '../core/exporter';
import { MarkdownParser } from '../parsers/markdown-parser';
import { PlainTextParser } from '../parsers/plaintext-parser';
import { DocxParser } from '../parsers/docx-parser';
import { PdfParser } from '../parsers/pdf-parser';
import { LLMProvider } from '../llm/provider';
import { EditOperation, RevisionParameters } from '../types/revision';
import { SECTION_REWRITE_SYSTEM, buildSectionRewritePrompt } from '../prompts/section-rewrite';
import { AUDIENCE_ADAPTATION_SYSTEM, buildAudienceAdaptationPrompt } from '../prompts/audience-adaptation';
import { computeDiff, formatDiffAsText, computeChangePercentage } from '../utils/diff';
import { countWords } from '../utils/token-counter';

export interface ToolDependencies {
  model: DocumentModel;
  structureMapper: StructureMapper;
  chunker: DocumentChunker;
  retrieval: RetrievalEngine;
  revisionStore: RevisionStore;
  mergeEngine: MergeEngine;
  consistencyChecker: ConsistencyChecker;
  exporter: DocumentExporter;
  llmProvider: LLMProvider;
}

// ─── load_document ─────────────────────────────────────────────────────────

export function createLoadDocumentTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'load_document',
      description: 'Load a document from text content. Accepts markdown, plain text, DOCX-extracted text, or PDF-extracted text.',
      parameters: [
        { name: 'content', type: 'string', description: 'The document text content', required: true },
        { name: 'title', type: 'string', description: 'Document title', required: true },
        { name: 'format', type: 'string', description: 'Source format: markdown, plaintext, docx, pdf', required: false, default: 'markdown', enum: ['markdown', 'plaintext', 'docx', 'pdf'] },
      ],
    },
    async execute(params) {
      const content = params.content as string;
      const title = params.title as string;
      const format = (params.format as string) ?? 'markdown';

      if (!content || !title) {
        return { success: false, error: 'Both content and title are required' };
      }

      let doc;
      switch (format) {
        case 'markdown':
          doc = new MarkdownParser().parse(content, title, deps.model);
          break;
        case 'plaintext':
          doc = new PlainTextParser().parse(content, title, deps.model);
          break;
        case 'docx':
          doc = new DocxParser().parse(content, title, deps.model);
          break;
        case 'pdf':
          doc = new PdfParser().parse(content, title, deps.model);
          break;
        default:
          return { success: false, error: `Unknown format: ${format}` };
      }

      // Index for retrieval
      await deps.retrieval.indexDocument(doc.id);

      return {
        success: true,
        data: {
          documentId: doc.id,
          title: doc.metadata.title,
          wordCount: doc.metadata.wordCount,
          sectionCount: doc.outline.length,
        },
      };
    },
  };
}

// ─── parse_document ────────────────────────────────────────────────────────

export function createParseDocumentTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'parse_document',
      description: 'Re-parse an already loaded document to update its structure detection.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const doc = deps.model.getDocument(documentId);
      if (!doc) return { success: false, error: 'Document not found' };

      await deps.retrieval.indexDocument(documentId);
      const map = deps.structureMapper.buildStructureMap(documentId);

      return {
        success: true,
        data: {
          documentId,
          totalSections: map?.totalSections ?? 0,
          totalWords: map?.totalWords ?? 0,
          chapters: map?.chapters ?? [],
        },
      };
    },
  };
}

// ─── map_document_structure ────────────────────────────────────────────────

export function createMapDocumentStructureTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'map_document_structure',
      description: 'Build and return the full hierarchical structure map of a document.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const map = deps.structureMapper.buildStructureMap(documentId);
      if (!map) return { success: false, error: 'Document not found' };

      return {
        success: true,
        data: {
          outline: deps.structureMapper.getHumanReadableOutline(documentId),
          structure: map,
        },
      };
    },
  };
}

// ─── list_sections ─────────────────────────────────────────────────────────

export function createListSectionsTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'list_sections',
      description: 'List all chapters and sections of a document with their IDs, titles, and status.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'level', type: 'number', description: 'Filter by heading level (1=chapters, 2=sections, etc.)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const level = params.level as number | undefined;

      const outline = deps.model.getOutline(documentId);
      if (outline.length === 0) return { success: false, error: 'Document not found or has no sections' };

      let filtered = outline.filter(e => e.type !== 'document');
      if (level !== undefined) {
        filtered = filtered.filter(e => e.level === level);
      }

      return {
        success: true,
        data: {
          sections: filtered.map(e => ({
            id: e.id,
            type: e.type,
            title: e.title,
            numbering: e.numbering,
            level: e.level,
            wordCount: e.wordCount,
            status: e.status,
          })),
          totalCount: filtered.length,
        },
      };
    },
  };
}

// ─── get_section ───────────────────────────────────────────────────────────

export function createGetSectionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'get_section',
      description: 'Get the full content of a specific section by ID, title, or numbering.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID', required: false },
        { name: 'title', type: 'string', description: 'Section title (fuzzy match)', required: false },
        { name: 'numbering', type: 'string', description: 'Section numbering (e.g., "1.2")', required: false },
        { name: 'includeChildren', type: 'boolean', description: 'Include child section content', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      let node;

      if (params.sectionId) {
        node = deps.model.getNode(documentId, params.sectionId as string);
      } else if (params.title) {
        node = deps.model.findNodeByTitle(documentId, params.title as string);
      } else if (params.numbering) {
        node = deps.model.findNodeByNumbering(documentId, params.numbering as string);
      } else {
        return { success: false, error: 'Provide sectionId, title, or numbering' };
      }

      if (!node) return { success: false, error: 'Section not found' };

      const content = params.includeChildren
        ? deps.model.getFullSectionContent(documentId, node.id)
        : node.content;

      return {
        success: true,
        data: {
          id: node.id,
          type: node.type,
          title: node.title,
          numbering: node.numbering,
          level: node.level,
          status: node.status,
          content,
          wordCount: countWords(content),
          childCount: node.children.length,
        },
      };
    },
  };
}

// ─── get_neighboring_context ───────────────────────────────────────────────

export function createGetNeighboringContextTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'get_neighboring_context',
      description: 'Get minimal context around a section: parent headings, neighboring sections, glossary, style guide.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID', required: true },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string;

      const context = deps.retrieval.getNeighboringContext(documentId, sectionId);
      const minimalContext = deps.retrieval.getMinimalContext(documentId, sectionId);

      return {
        success: true,
        data: {
          minimalContext,
          ancestors: context.ancestors.map(n => ({ id: n.id, title: n.title, type: n.type })),
          previousSection: context.previous ? { id: context.previous.id, title: context.previous.title } : null,
          nextSection: context.next ? { id: context.next.id, title: context.next.title } : null,
          childSections: context.children.map(n => ({ id: n.id, title: n.title })),
          glossary: deps.retrieval.getGlossary(documentId),
          styleGuide: deps.retrieval.getStyleGuide(documentId),
        },
      };
    },
  };
}

// ─── semantic_retrieve_sections ────────────────────────────────────────────

export function createSemanticRetrieveSectionsTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'semantic_retrieve_sections',
      description: 'Search for sections semantically related to a query.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'query', type: 'string', description: 'Search query', required: true },
        { name: 'topK', type: 'number', description: 'Number of results (default 5)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const query = params.query as string;
      const topK = (params.topK as number) ?? 5;

      const results = await deps.retrieval.semanticSearch(documentId, query, topK);

      return {
        success: true,
        data: { results, query, totalResults: results.length },
      };
    },
  };
}

// ─── rewrite_section ───────────────────────────────────────────────────────

export function createRewriteSectionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'rewrite_section',
      description: 'Rewrite a document section using the LLM. Creates a revision for approval.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID to rewrite', required: true },
        { name: 'instructions', type: 'string', description: 'Rewriting instructions', required: true },
        { name: 'preserveStructure', type: 'boolean', description: 'Preserve original structure (default true)', required: false },
        { name: 'preserveNumbering', type: 'boolean', description: 'Preserve numbering (default true)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string;
      const instructions = params.instructions as string;

      const node = deps.model.getNode(documentId, sectionId);
      if (!node) return { success: false, error: 'Section not found' };

      const context = deps.retrieval.getMinimalContext(documentId, sectionId);
      const styleGuide = deps.retrieval.getStyleGuide(documentId);

      const prompt = buildSectionRewritePrompt({
        sectionTitle: node.title,
        sectionContent: node.content,
        instructions,
        context,
        styleGuide: styleGuide !== 'No style guide configured.' ? styleGuide : undefined,
      });

      const response = await deps.llmProvider.complete([
        { role: 'system', content: SECTION_REWRITE_SYSTEM },
        { role: 'user', content: prompt },
      ], { temperature: 0.3 });

      // Extract content and rationale
      const parts = response.content.split('---RATIONALE---');
      const revisedContent = parts[0].trim();
      const rationale = parts[1]?.trim();

      const revisionParams: RevisionParameters = {
        instructions,
        preserveStructure: (params.preserveStructure as boolean) ?? true,
        preserveNumbering: (params.preserveNumbering as boolean) ?? true,
      };

      const revision = deps.revisionStore.createRevision(
        documentId, sectionId, 'rewrite', node.content, revisedContent,
        { rationale, parameters: revisionParams }
      );

      deps.model.updateNodeStatus(documentId, sectionId, 'revised');

      return {
        success: true,
        data: {
          revisionId: revision.id,
          sectionId,
          sectionTitle: node.title,
          wordCountBefore: countWords(node.content),
          wordCountAfter: countWords(revisedContent),
          changePercentage: computeChangePercentage(node.content, revisedContent),
          rationale,
        },
      };
    },
  };
}

// ─── adapt_section_for_audience ────────────────────────────────────────────

export function createAdaptSectionForAudienceTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'adapt_section_for_audience',
      description: 'Adapt a document section for a different target audience.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID', required: true },
        { name: 'targetAudience', type: 'string', description: 'Target audience (e.g., "medical professionals", "general public", "executives")', required: true },
        { name: 'currentAudience', type: 'string', description: 'Current audience (optional)', required: false },
        { name: 'additionalInstructions', type: 'string', description: 'Extra instructions for adaptation', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string;
      const targetAudience = params.targetAudience as string;
      const currentAudience = (params.currentAudience as string) ?? 'general';

      const node = deps.model.getNode(documentId, sectionId);
      if (!node) return { success: false, error: 'Section not found' };

      const context = deps.retrieval.getMinimalContext(documentId, sectionId);

      const prompt = buildAudienceAdaptationPrompt({
        sectionTitle: node.title,
        sectionContent: node.content,
        currentAudience,
        targetAudience,
        context,
        additionalInstructions: params.additionalInstructions as string | undefined,
      });

      const response = await deps.llmProvider.complete([
        { role: 'system', content: AUDIENCE_ADAPTATION_SYSTEM },
        { role: 'user', content: prompt },
      ], { temperature: 0.3 });

      const revisedContent = response.content.trim();

      const revision = deps.revisionStore.createRevision(
        documentId, sectionId, 'adapt', node.content, revisedContent,
        {
          rationale: `Adapted for ${targetAudience} audience`,
          parameters: { targetAudience, instructions: params.additionalInstructions as string },
        }
      );

      deps.model.updateNodeStatus(documentId, sectionId, 'revised');

      return {
        success: true,
        data: {
          revisionId: revision.id,
          sectionId,
          sectionTitle: node.title,
          targetAudience,
          wordCountBefore: countWords(node.content),
          wordCountAfter: countWords(revisedContent),
          changePercentage: computeChangePercentage(node.content, revisedContent),
        },
      };
    },
  };
}

// ─── summarize_section ─────────────────────────────────────────────────────

export function createSummarizeSectionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'summarize_section',
      description: 'Generate a summary of a document section.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID', required: true },
        { name: 'maxWords', type: 'number', description: 'Maximum words in summary (default 200)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string;
      const maxWords = (params.maxWords as number) ?? 200;

      const node = deps.model.getNode(documentId, sectionId);
      if (!node) return { success: false, error: 'Section not found' };

      const content = deps.model.getFullSectionContent(documentId, sectionId);

      const response = await deps.llmProvider.complete([
        { role: 'system', content: 'You are a precise document summarizer. Produce concise summaries that capture key points without adding new information.' },
        { role: 'user', content: `Summarize the following section in no more than ${maxWords} words. Preserve key facts and main arguments.\n\nSECTION: "${node.title}"\n\n${content}` },
      ], { temperature: 0.2 });

      return {
        success: true,
        data: {
          sectionId,
          sectionTitle: node.title,
          summary: response.content.trim(),
          originalWordCount: countWords(content),
          summaryWordCount: countWords(response.content),
        },
      };
    },
  };
}

// ─── suggest_improvements ──────────────────────────────────────────────────

export function createSuggestImprovementsTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'suggest_improvements',
      description: 'Analyze a section and suggest improvements, clarifications, or additions.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID', required: true },
        { name: 'focusAreas', type: 'string', description: 'Comma-separated focus areas (e.g., "clarity,evidence,structure")', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string;
      const focusAreas = params.focusAreas as string | undefined;

      const node = deps.model.getNode(documentId, sectionId);
      if (!node) return { success: false, error: 'Section not found' };

      const context = deps.retrieval.getMinimalContext(documentId, sectionId);

      let prompt = `Analyze the following section and suggest specific improvements.

SECTION: "${node.title}"

CONTEXT:
${context}

CONTENT:
---
${node.content}
---`;

      if (focusAreas) {
        prompt += `\n\nFOCUS AREAS: ${focusAreas}`;
      }

      prompt += `\n\nProvide specific, actionable suggestions. For each suggestion indicate:
1. What to improve
2. Why it should be improved
3. A concrete example of the improvement

Use [REFERENCE NEEDED] for any claims that need citations.
Format as a numbered list.`;

      const response = await deps.llmProvider.complete([
        { role: 'system', content: 'You are an expert document reviewer providing constructive, specific suggestions for improvement. Never invent facts or references.' },
        { role: 'user', content: prompt },
      ], { temperature: 0.4 });

      return {
        success: true,
        data: {
          sectionId,
          sectionTitle: node.title,
          suggestions: response.content.trim(),
          wordCount: countWords(node.content),
        },
      };
    },
  };
}

// ─── compare_original_vs_revision ──────────────────────────────────────────

export function createCompareRevisionsTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'compare_original_vs_revision',
      description: 'Compare a section\'s original content with a proposed revision, showing the diff.',
      parameters: [
        { name: 'revisionId', type: 'string', description: 'Revision ID', required: true },
      ],
    },
    async execute(params) {
      const revisionId = params.revisionId as string;
      const revision = deps.revisionStore.getRevision(revisionId);
      if (!revision) return { success: false, error: 'Revision not found' };

      const diff = computeDiff(revision.originalContent, revision.revisedContent);
      const diffText = formatDiffAsText(diff);

      return {
        success: true,
        data: {
          revisionId,
          sectionId: revision.sectionId,
          operation: revision.operation,
          status: revision.status,
          original: revision.originalContent,
          revised: revision.revisedContent,
          diff: diffText,
          changePercentage: computeChangePercentage(revision.originalContent, revision.revisedContent),
          wordCountBefore: countWords(revision.originalContent),
          wordCountAfter: countWords(revision.revisedContent),
          rationale: revision.rationale,
        },
      };
    },
  };
}

// ─── approve_revision ──────────────────────────────────────────────────────

export function createApproveRevisionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'approve_revision',
      description: 'Approve a pending revision for later merging into the master document.',
      parameters: [
        { name: 'revisionId', type: 'string', description: 'Revision ID', required: true },
      ],
    },
    async execute(params) {
      const revisionId = params.revisionId as string;
      const revision = deps.revisionStore.getRevision(revisionId);
      if (!revision) return { success: false, error: 'Revision not found' };

      const approved = deps.revisionStore.approveRevision(revisionId);
      if (!approved) return { success: false, error: `Cannot approve revision (current status: ${revision.status})` };

      deps.model.updateNodeStatus(revision.documentId, revision.sectionId, 'approved');

      return {
        success: true,
        data: { revisionId, status: 'approved', sectionId: revision.sectionId },
      };
    },
  };
}

// ─── reject_revision ───────────────────────────────────────────────────────

export function createRejectRevisionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'reject_revision',
      description: 'Reject a pending revision with an optional reason.',
      parameters: [
        { name: 'revisionId', type: 'string', description: 'Revision ID', required: true },
        { name: 'reason', type: 'string', description: 'Rejection reason', required: false },
      ],
    },
    async execute(params) {
      const revisionId = params.revisionId as string;
      const reason = params.reason as string | undefined;

      const revision = deps.revisionStore.getRevision(revisionId);
      if (!revision) return { success: false, error: 'Revision not found' };

      const rejected = deps.revisionStore.rejectRevision(revisionId, reason);
      if (!rejected) return { success: false, error: `Cannot reject revision (current status: ${revision.status})` };

      deps.model.updateNodeStatus(revision.documentId, revision.sectionId, 'rejected');

      return {
        success: true,
        data: { revisionId, status: 'rejected', sectionId: revision.sectionId, reason },
      };
    },
  };
}

// ─── merge_revision ────────────────────────────────────────────────────────

export function createMergeRevisionTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'merge_revision',
      description: 'Merge an approved revision into the master document.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'revisionId', type: 'string', description: 'Revision ID (or "all" to merge all approved)', required: true },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const revisionId = params.revisionId as string;

      let result;
      if (revisionId === 'all') {
        result = deps.mergeEngine.mergeAllApproved(documentId);
      } else {
        result = deps.mergeEngine.mergeRevision(documentId, revisionId);
      }

      return {
        success: result.success,
        data: result,
        error: result.success ? undefined : `Merge failed: ${result.conflicts.map(c => c.reason).join('; ')}`,
      };
    },
  };
}

// ─── run_global_consistency_check ──────────────────────────────────────────

export function createConsistencyCheckTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'run_global_consistency_check',
      description: 'Run a global consistency check across the entire document or specific sections.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionIds', type: 'string', description: 'Comma-separated section IDs to focus on (optional)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionIdsStr = params.sectionIds as string | undefined;

      let report;
      if (sectionIdsStr) {
        const sectionIds = sectionIdsStr.split(',').map(s => s.trim());
        report = deps.consistencyChecker.checkChangedSections(documentId, sectionIds);
      } else {
        report = deps.consistencyChecker.runFullCheck(documentId);
      }

      return {
        success: true,
        data: report,
      };
    },
  };
}

// ─── export_document ───────────────────────────────────────────────────────

export function createExportDocumentTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'export_document',
      description: 'Export the document in a specified format: markdown, json, sections, diff, or docx_intermediate.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'format', type: 'string', description: 'Export format', required: true, enum: ['markdown', 'json', 'sections', 'diff', 'docx_intermediate'] },
        { name: 'includeMetadata', type: 'boolean', description: 'Include metadata in export', required: false },
        { name: 'includeToc', type: 'boolean', description: 'Include table of contents', required: false },
        { name: 'sectionIds', type: 'string', description: 'Comma-separated section IDs to export (optional)', required: false },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const format = params.format as ExportFormat;
      const sectionIdsStr = params.sectionIds as string | undefined;
      const sectionIds = sectionIdsStr ? sectionIdsStr.split(',').map(s => s.trim()) : undefined;

      const result = deps.exporter.export(documentId, {
        format,
        includeMetadata: (params.includeMetadata as boolean) ?? true,
        includeToc: (params.includeToc as boolean) ?? false,
        sectionIds,
      });

      if (!result) return { success: false, error: 'Export failed — document not found' };

      return {
        success: true,
        data: result,
      };
    },
  };
}

// ─── get_revision_history ──────────────────────────────────────────────────

export function createGetRevisionHistoryTool(deps: ToolDependencies): Tool {
  return {
    schema: {
      name: 'get_revision_history',
      description: 'Get the revision history for a document or a specific section.',
      parameters: [
        { name: 'documentId', type: 'string', description: 'Document ID', required: true },
        { name: 'sectionId', type: 'string', description: 'Section ID (optional, for section-specific history)', required: false },
        { name: 'status', type: 'string', description: 'Filter by status: pending, approved, rejected, merged', required: false, enum: ['pending', 'approved', 'rejected', 'merged'] },
      ],
    },
    async execute(params) {
      const documentId = params.documentId as string;
      const sectionId = params.sectionId as string | undefined;
      const status = params.status as RevisionStatus | undefined;

      type RevisionStatus = 'pending' | 'approved' | 'rejected' | 'merged';

      let revisions;
      if (sectionId) {
        revisions = deps.revisionStore.getRevisionsForSection(documentId, sectionId, status);
      } else {
        revisions = deps.revisionStore.getRevisionsForDocument(documentId, status);
      }

      const summaries = revisions.map(r => ({
        id: r.id,
        sectionId: r.sectionId,
        operation: r.operation,
        status: r.status,
        createdAt: r.createdAt,
        wordCountBefore: countWords(r.originalContent),
        wordCountAfter: countWords(r.revisedContent),
        changePercentage: computeChangePercentage(r.originalContent, r.revisedContent),
        rationale: r.rationale,
      }));

      return {
        success: true,
        data: {
          documentId,
          sectionId,
          revisions: summaries,
          totalCount: summaries.length,
        },
      };
    },
  };
}

// ─── Register all tools ────────────────────────────────────────────────────

export function createAllTools(deps: ToolDependencies): Tool[] {
  return [
    createLoadDocumentTool(deps),
    createParseDocumentTool(deps),
    createMapDocumentStructureTool(deps),
    createListSectionsTool(deps),
    createGetSectionTool(deps),
    createGetNeighboringContextTool(deps),
    createSemanticRetrieveSectionsTool(deps),
    createRewriteSectionTool(deps),
    createAdaptSectionForAudienceTool(deps),
    createSummarizeSectionTool(deps),
    createSuggestImprovementsTool(deps),
    createCompareRevisionsTool(deps),
    createApproveRevisionTool(deps),
    createRejectRevisionTool(deps),
    createMergeRevisionTool(deps),
    createConsistencyCheckTool(deps),
    createExportDocumentTool(deps),
    createGetRevisionHistoryTool(deps),
  ];
}
