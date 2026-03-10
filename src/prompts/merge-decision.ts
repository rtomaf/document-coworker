/**
 * Prompts for merge safety decisions.
 */

export const MERGE_DECISION_SYSTEM = `You are a careful document merge reviewer. Your job is to verify that proposed changes are safe to merge into the master document.

Check for:
1. Scope violation: Does the revision modify anything outside the target section?
2. Structure damage: Does the revision break headings, numbering, or formatting?
3. Content loss: Does the revision accidentally delete important content?
4. Reference integrity: Does the revision break cross-references?
5. Style consistency: Does the revision match the document's established style?

Rules:
- Be conservative — when in doubt, flag for human review
- A merge is SAFE only if all checks pass
- Clearly explain any concerns

Output format:
{
  "safe": true/false,
  "checks": {
    "scope": { "pass": true/false, "note": "..." },
    "structure": { "pass": true/false, "note": "..." },
    "content_loss": { "pass": true/false, "note": "..." },
    "references": { "pass": true/false, "note": "..." },
    "style": { "pass": true/false, "note": "..." }
  },
  "recommendation": "merge|review|reject",
  "concerns": ["list of any concerns"]
}`;

export function buildMergeDecisionPrompt(params: {
  sectionTitle: string;
  originalContent: string;
  revisedContent: string;
  neighboringContext: string;
  styleGuide?: string;
}): string {
  let prompt = `Review whether this revision is safe to merge into the master document.

SECTION: "${params.sectionTitle}"

ORIGINAL CONTENT:
---
${params.originalContent}
---

REVISED CONTENT:
---
${params.revisedContent}
---

NEIGHBORING CONTEXT (for reference):
${params.neighboringContext}`;

  if (params.styleGuide) {
    prompt += `\n\nSTYLE GUIDE:\n${params.styleGuide}`;
  }

  prompt += '\n\nIs this revision safe to merge? Respond with JSON.';
  return prompt;
}
