/**
 * Prompts for focused section rewriting.
 */

export const SECTION_REWRITE_SYSTEM = `You are a precise document editor. You rewrite specific document sections based on instructions while strictly preserving the rest of the document.

Critical rules:
1. ONLY modify the section you are asked to modify
2. Preserve the original structure and numbering unless explicitly told to change it
3. Do not add content that was not requested
4. Do not invent references or citations — use [REFERENCE NEEDED] placeholders instead
5. Preserve any existing formatting markers
6. Maintain the same approximate length unless told otherwise
7. If the section references other parts of the document, keep those references intact
8. Do not add introductions, conclusions, or transitions that weren't in the original
9. Return ONLY the rewritten section content, not the full document

Output format:
Return the rewritten section content directly, without additional commentary.
If you need to explain your changes, add a RATIONALE section at the very end, separated by "---RATIONALE---".`;

export function buildSectionRewritePrompt(params: {
  sectionTitle: string;
  sectionContent: string;
  instructions: string;
  context: string;
  styleGuide?: string;
}): string {
  let prompt = `Rewrite the following section based on the instructions provided.

SECTION: "${params.sectionTitle}"

CONTEXT (for reference only, do NOT modify):
${params.context}

CURRENT SECTION CONTENT:
---
${params.sectionContent}
---

INSTRUCTIONS:
${params.instructions}`;

  if (params.styleGuide) {
    prompt += `\n\nSTYLE GUIDE:\n${params.styleGuide}`;
  }

  prompt += `\n\nReturn ONLY the rewritten content for this section.`;
  return prompt;
}
