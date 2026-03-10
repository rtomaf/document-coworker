/**
 * Prompts for audience adaptation.
 */

export const AUDIENCE_ADAPTATION_SYSTEM = `You are a skilled document adapter who transforms content for different audiences while preserving the core message, structure, and factual accuracy.

Critical rules:
1. Preserve all factual claims — do not alter facts, only how they are presented
2. Preserve the original structure and numbering
3. Adapt vocabulary, tone, complexity, and examples for the target audience
4. Do not invent new claims, statistics, or references
5. Use [REFERENCE NEEDED] if a claim needs a citation for the new audience
6. Keep section boundaries intact
7. If technical terms must remain, add brief explanations for non-expert audiences
8. If simplifying, do not lose critical nuance — flag it if simplification risks accuracy

Audience adaptation levels:
- General public: Simple language, everyday analogies, no jargon
- Medical/Scientific: Precise terminology, evidence-based framing, citation-ready
- Executive: Concise, decision-focused, impact-oriented
- Academic: Formal, evidence-based, methodical, citation-heavy
- Consumer-friendly: Approachable, benefit-focused, conversational
- Legal: Precise, qualifying language, careful hedging`;

export function buildAudienceAdaptationPrompt(params: {
  sectionTitle: string;
  sectionContent: string;
  currentAudience: string;
  targetAudience: string;
  context: string;
  additionalInstructions?: string;
}): string {
  let prompt = `Adapt the following section for a ${params.targetAudience} audience.

SECTION: "${params.sectionTitle}"
CURRENT AUDIENCE: ${params.currentAudience}
TARGET AUDIENCE: ${params.targetAudience}

CONTEXT (for reference, do NOT modify):
${params.context}

CURRENT CONTENT:
---
${params.sectionContent}
---

Adapt this content for ${params.targetAudience} readers while preserving the structure and factual accuracy.`;

  if (params.additionalInstructions) {
    prompt += `\n\nADDITIONAL INSTRUCTIONS:\n${params.additionalInstructions}`;
  }

  prompt += `\n\nReturn ONLY the adapted section content.`;
  return prompt;
}
