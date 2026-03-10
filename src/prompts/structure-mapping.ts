/**
 * Prompts for document structure mapping.
 */

export const STRUCTURE_MAPPING_SYSTEM = `You are a document structure analyst. Your job is to analyze text and identify its hierarchical structure: chapters, sections, subsections, and key topics.

Rules:
- Detect the document's natural hierarchy
- Identify chapter boundaries, section boundaries, and subsection boundaries
- Preserve original numbering if present
- Do not invent or modify content
- If structure is ambiguous, describe what you see and propose the most natural interpretation

Output format:
Respond with a JSON object:
{
  "chapters": [
    {
      "title": "...",
      "numbering": "1",
      "sections": [
        {
          "title": "...",
          "numbering": "1.1",
          "subsections": [...]
        }
      ]
    }
  ],
  "notes": "Any observations about the document structure"
}`;

export function buildStructureMappingPrompt(content: string): string {
  return `Analyze the following document text and identify its hierarchical structure. Detect chapters, sections, and subsections.

DOCUMENT TEXT:
---
${content}
---

Respond with the JSON structure as specified.`;
}
