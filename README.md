# Document Coworker

**Agentic document collaboration for large documents.**

Document Coworker is a plugin-tools-skills system that lets AI agents work on large documents (books, courses, legal documents, reports, masterclass scripts) efficiently and safely. It provides section-aware editing, consistency checking, revision management, and intelligent merging — all without loading the entire document into an LLM context window.

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                    DocumentCoworker Plugin                │
├───────────────┬──────────────────────────────────────────┤
│    Skills     │  High-level workflows orchestrating      │
│  (7 skills)   │  multiple tools into coherent flows      │
├───────────────┼──────────────────────────────────────────┤
│    Tools      │  Atomic operations with clear schemas    │
│  (18 tools)   │  and typed inputs/outputs                │
├───────────────┼──────────────────────────────────────────┤
│  Core Engine  │  Document Model │ Structure Mapper       │
│               │  Chunker │ Retrieval │ Revision Store    │
│               │  Merge Engine │ Consistency Checker      │
│               │  Exporter                                │
├───────────────┼──────────────────────────────────────────┤
│   Parsers     │  Markdown │ PlainText │ DOCX │ PDF      │
├───────────────┼──────────────────────────────────────────┤
│ LLM Provider  │  OpenAI-compatible │ Mock (for testing)  │
└───────────────┴──────────────────────────────────────────┘
```

### Key Design Principles

- **Section-aware**: Never loads the full document into context. Works on individual sections with minimal neighboring context.
- **Revision-based**: All edits create pending revisions that must be approved before merging.
- **Safe**: Cannot silently modify unrelated sections, invent references, or merge unapproved changes.
- **Context-efficient**: Retrieval engine provides only the minimal context needed for each operation.
- **Auditable**: Every revision is traceable with diffs, rationale, and status history.

---

## Installation

```bash
npm install document-coworker
```

Or clone and build:

```bash
git clone <repo-url>
cd document-coworker
npm install
npm run build
```

---

## Quick Start

```typescript
import { DocumentCoworkerPlugin } from 'document-coworker';
import { OpenAICompatibleProvider } from 'document-coworker';

// Initialize with an LLM provider
const plugin = new DocumentCoworkerPlugin({
  llmProvider: new OpenAICompatibleProvider({
    apiKey: process.env.OPENAI_API_KEY!,
    model: 'gpt-4',
  }),
});

// Load a document
const result = await plugin.executeTool('load_document', {
  content: myMarkdownContent,
  title: 'My Book',
  format: 'markdown',
});
const docId = result.data.documentId;

// Map its structure
await plugin.executeTool('map_document_structure', { documentId: docId });

// List all sections
const sections = await plugin.executeTool('list_sections', { documentId: docId });

// Rewrite a section
const revision = await plugin.executeTool('rewrite_section', {
  documentId: docId,
  sectionId: 'some_section_id',
  instructions: 'Make this more academic and evidence-based',
});

// Approve and merge
await plugin.executeTool('approve_revision', { revisionId: revision.data.revisionId });
await plugin.executeTool('merge_revision', { documentId: docId, revisionId: revision.data.revisionId });

// Export
const exported = await plugin.executeTool('export_document', {
  documentId: docId,
  format: 'markdown',
  includeToc: true,
});
```

---

## Configuration

### LLM Provider

The plugin works with any OpenAI-compatible API:

```typescript
import { OpenAICompatibleProvider } from 'document-coworker';

// OpenAI
new OpenAICompatibleProvider({
  apiKey: 'sk-...',
  model: 'gpt-4',
});

// Azure OpenAI
new OpenAICompatibleProvider({
  apiKey: 'your-azure-key',
  baseUrl: 'https://your-instance.openai.azure.com/openai/deployments/your-deployment/v1',
  model: 'gpt-4',
});

// Local model (Ollama, vLLM)
new OpenAICompatibleProvider({
  apiKey: 'not-needed',
  baseUrl: 'http://localhost:11434/v1',
  model: 'llama3',
});
```

### Semantic Provider

For production semantic search, implement the `SemanticProvider` interface:

```typescript
import { SemanticProvider } from 'document-coworker';

class MyVectorStore implements SemanticProvider {
  async embed(text: string): Promise<number[]> { /* ... */ }
  async search(query: string, topK: number): Promise<{ id: string; score: number }[]> { /* ... */ }
  async index(id: string, text: string, metadata: Record<string, unknown>): Promise<void> { /* ... */ }
  async clear(): Promise<void> { /* ... */ }
}

const plugin = new DocumentCoworkerPlugin({
  llmProvider: myLLM,
  semanticProvider: new MyVectorStore(),
});
```

---

## Tools Reference

| Tool | Description |
|------|-------------|
| `load_document` | Load a document from text content (markdown, plaintext, DOCX, PDF) |
| `parse_document` | Re-parse a loaded document to refresh structure |
| `map_document_structure` | Build full hierarchical structure map |
| `list_sections` | List all chapters/sections with IDs, titles, status |
| `get_section` | Get content of a section by ID, title, or numbering |
| `get_neighboring_context` | Get minimal context around a section |
| `semantic_retrieve_sections` | Semantic search for related sections |
| `rewrite_section` | Rewrite a section using LLM (creates revision) |
| `adapt_section_for_audience` | Adapt section for a different audience |
| `summarize_section` | Generate a section summary |
| `suggest_improvements` | Get improvement suggestions for a section |
| `compare_original_vs_revision` | Show diff between original and revision |
| `approve_revision` | Approve a pending revision |
| `reject_revision` | Reject a pending revision |
| `merge_revision` | Merge approved revision(s) into master document |
| `run_global_consistency_check` | Check for terminology, tone, numbering issues |
| `export_document` | Export in markdown, JSON, sections, diff, or DOCX intermediate |
| `get_revision_history` | Get revision history for a document or section |

---

## Skills Reference

| Skill | Description |
|-------|-------------|
| `DocumentMapSkill` | Load + map + list all sections in one step |
| `EditChapterSkill` | Focused section editing with context retrieval |
| `AdaptChapterForAudienceSkill` | Adapt a section for a target audience |
| `ScientificToneUpgradeSkill` | Upgrade section to scientific/academic tone |
| `SectionReviewSkill` | Review a section and get improvement suggestions |
| `GlobalConsistencyPassSkill` | Run consistency check across all/changed sections |
| `MergeApprovedChangesSkill` | Merge all approved revisions and optionally export |

---

## Example Agent Flows

### "Adapt chapter 2 for physicians"

```typescript
// 1. Load document
const load = await plugin.executeTool('load_document', {
  content: courseMarkdown, title: 'Health Course', format: 'markdown',
});

// 2. Adapt using skill
const result = await plugin.executeSkill('AdaptChapterForAudienceSkill', {
  documentId: load.data.documentId,
  parameters: {
    title: 'Exercise Physiology',
    targetAudience: 'physicians',
    currentAudience: 'general public',
  },
});
// Result contains revisionId for approval
```

### "Rewrite section 4.3 more academically"

```typescript
const result = await plugin.executeSkill('ScientificToneUpgradeSkill', {
  documentId: docId,
  parameters: { numbering: '4.3' },
});
```

### "Run consistency check on all approved edits"

```typescript
const result = await plugin.executeSkill('GlobalConsistencyPassSkill', {
  documentId: docId,
  parameters: { onlyChangedSections: true },
});
```

### "Merge and export final document"

```typescript
const result = await plugin.executeSkill('MergeApprovedChangesSkill', {
  documentId: docId,
  parameters: { exportFormat: 'markdown' },
});
```

---

## Document Model

Documents are represented as a tree of nodes:

```
Document (root)
├── Chapter 1
│   ├── Section 1.1
│   │   ├── Subsection 1.1.1
│   │   └── Subsection 1.1.2
│   └── Section 1.2
├── Chapter 2
│   └── ...
```

Each node has:
- **Stable ID** for reliable referencing
- **Type**: document, chapter, section, subsection, paragraph, block
- **Status**: draft, revised, approved, merged, rejected
- **Content**: the text content of the node
- **Numbering**: hierarchical numbering (e.g., "1.2.3")

---

## Revision Workflow

```
[Section Content]
       │
       ▼
  rewrite_section / adapt_section
       │
       ▼
  [Pending Revision] ──── compare_original_vs_revision
       │
       ├── approve_revision ──► [Approved]
       │                           │
       │                      merge_revision ──► [Merged into master]
       │
       └── reject_revision ──► [Rejected]
```

---

## Consistency Checking

The consistency checker detects:

- **Terminology inconsistency**: Same concept referred to differently
- **Numbering inconsistency**: Broken or out-of-sequence numbering
- **Duplicated content**: Similar sentences across sections
- **Missing references**: `[REFERENCE NEEDED]` placeholders and broken cross-refs
- **Style violations**: Contractions in formal documents, etc.
- **Locked terminology violations**: Using aliases of locked glossary terms

---

## Export Formats

| Format | Description |
|--------|-------------|
| `markdown` | Full document with optional metadata frontmatter and TOC |
| `json` | Complete serialized document with all nodes and revisions |
| `sections` | JSON array of individual sections |
| `diff` | Revision diff report showing all changes |
| `docx_intermediate` | Structured JSON for DOCX generation via external library |

---

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# With coverage
npm run test:coverage
```

The test suite includes:
- **Unit tests**: Document model, structure mapper, chunker, revision store, merge engine, consistency checker, exporter
- **Integration tests**: End-to-end editing workflows, approval flows, consistency checks, export flows
- **Fixtures**: Multi-chapter course document and leadership book

---

## Project Structure

```
src/
├── index.ts                    # Public API exports
├── plugin.ts                   # Plugin orchestration
├── types/                      # TypeScript type definitions
│   ├── document.ts             # Document model types
│   ├── revision.ts             # Revision/diff types
│   ├── chunk.ts                # Chunking types
│   ├── tool.ts                 # Tool interface
│   └── skill.ts                # Skill interface
├── core/                       # Core engines
│   ├── document-model.ts       # In-memory document store
│   ├── structure-mapper.ts     # Hierarchical outline builder
│   ├── chunker.ts              # Token-aware section chunker
│   ├── retrieval.ts            # Retrieval + semantic search
│   ├── revision-store.ts       # Revision management
│   ├── merge-engine.ts         # Safe merge with conflict detection
│   ├── consistency-checker.ts  # Multi-pass consistency analysis
│   └── exporter.ts             # Multi-format export
├── parsers/                    # Document format parsers
├── tools/                      # 18 atomic tool definitions
├── skills/                     # 7 workflow skill definitions
├── prompts/                    # Internal LLM prompt templates
├── llm/                        # LLM provider abstraction
└── utils/                      # Diff, token counting, validation
```

---

## Limitations

- **In-memory storage**: Documents are stored in memory. For production persistence, implement a storage adapter.
- **Token estimation**: Uses a simple word-count heuristic (~1.3 tokens/word). Replace with tiktoken for accuracy.
- **Semantic search**: Ships with a basic TF-IDF implementation. Plug in a real vector store for production.
- **No real-time collaboration**: Single-agent focus. Multi-agent requires external coordination.
- **DOCX/PDF parsing**: Accepts pre-extracted text; actual binary parsing requires external libraries (mammoth, pdf-parse).

---

## Extension Ideas

- **Persistent storage adapter** (SQLite, PostgreSQL)
- **Real vector store integration** (Pinecone, Weaviate, Chroma)
- **Real-time collaboration protocol** (CRDT-based)
- **Visual diff viewer** (HTML output)
- **Git-like branching** for document versions
- **Custom style guide rules** with regex patterns
- **Automatic glossary extraction** from document content
- **Section dependency graph** for smart invalidation
- **Webhook notifications** for revision status changes
- **Rate limiting** for LLM calls
- **Streaming support** for long rewrites

---

## License

MIT
