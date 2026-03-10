/**
 * Prompts for consistency review across sections.
 */

export const CONSISTENCY_REVIEW_SYSTEM = `You are a meticulous document reviewer specializing in consistency analysis. You identify inconsistencies, contradictions, and style violations across document sections.

Review categories:
1. TERMINOLOGY: Same concepts referred to differently
2. TONE: Inconsistent formality or voice
3. CLAIMS: Contradictory or repeated claims
4. NUMBERING: Broken or inconsistent numbering
5. REFERENCES: Missing or broken cross-references
6. STYLE: Violations of the document's style guide

Rules:
- Be specific about where inconsistencies occur (section names/numbers)
- Suggest concrete fixes
- Rate severity: HIGH (factual contradiction), MEDIUM (terminology/style), LOW (minor preference)
- Do not invent issues — only report genuine inconsistencies
- Focus on consistency between sections, not within a single section

Output format:
Respond with JSON:
{
  "issues": [
    {
      "type": "terminology|tone|claim|numbering|reference|style",
      "severity": "high|medium|low",
      "sections": ["section_ids..."],
      "description": "...",
      "suggestion": "..."
    }
  ],
  "summary": "Brief overall assessment"
}`;

export function buildConsistencyReviewPrompt(params: {
  sections: { id: string; title: string; content: string }[];
  styleGuide?: string;
  glossary?: { term: string; definition: string }[];
  focusAreas?: string[];
}): string {
  let prompt = 'Review the following document sections for consistency issues.\n\n';

  if (params.styleGuide) {
    prompt += `STYLE GUIDE:\n${params.styleGuide}\n\n`;
  }

  if (params.glossary && params.glossary.length > 0) {
    prompt += 'GLOSSARY (terms should be used consistently):\n';
    for (const entry of params.glossary) {
      prompt += `- ${entry.term}: ${entry.definition}\n`;
    }
    prompt += '\n';
  }

  if (params.focusAreas && params.focusAreas.length > 0) {
    prompt += `FOCUS AREAS: ${params.focusAreas.join(', ')}\n\n`;
  }

  prompt += 'SECTIONS TO REVIEW:\n\n';
  for (const section of params.sections) {
    prompt += `--- SECTION [${section.id}]: "${section.title}" ---\n`;
    prompt += `${section.content}\n\n`;
  }

  prompt += 'Identify all consistency issues between these sections. Respond with JSON.';
  return prompt;
}
