/**
 * Simple token estimation.
 * Uses a word-based heuristic (avg ~1.3 tokens per word for English).
 * Replace with a proper tokenizer (e.g., tiktoken) for production accuracy.
 */

const TOKENS_PER_WORD = 1.3;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const words = text.split(/\s+/).filter(w => w.length > 0);
  return Math.ceil(words.length * TOKENS_PER_WORD);
}

export function countWords(text: string): number {
  if (!text) return 0;
  return text.split(/\s+/).filter(w => w.length > 0).length;
}

export function truncateToTokens(text: string, maxTokens: number): string {
  const words = text.split(/\s+/).filter(w => w.length > 0);
  const maxWords = Math.floor(maxTokens / TOKENS_PER_WORD);
  if (words.length <= maxWords) return text;
  return words.slice(0, maxWords).join(' ');
}
