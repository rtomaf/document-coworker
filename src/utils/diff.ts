/**
 * Simple line-based diff implementation.
 * Produces a list of additions, deletions, and unchanged lines.
 */

import { DiffEntry } from '../types/revision';

export function computeDiff(original: string, revised: string): DiffEntry[] {
  const originalLines = original.split('\n');
  const revisedLines = revised.split('\n');
  const diff: DiffEntry[] = [];

  const lcs = longestCommonSubsequence(originalLines, revisedLines);

  let oi = 0;
  let ri = 0;
  let li = 0;

  while (oi < originalLines.length || ri < revisedLines.length) {
    if (li < lcs.length && oi < originalLines.length && ri < revisedLines.length
        && originalLines[oi] === lcs[li] && revisedLines[ri] === lcs[li]) {
      diff.push({ type: 'unchanged', content: originalLines[oi], lineNumber: ri + 1 });
      oi++;
      ri++;
      li++;
    } else if (oi < originalLines.length && (li >= lcs.length || originalLines[oi] !== lcs[li])) {
      diff.push({ type: 'deletion', content: originalLines[oi], lineNumber: oi + 1 });
      oi++;
    } else if (ri < revisedLines.length && (li >= lcs.length || revisedLines[ri] !== lcs[li])) {
      diff.push({ type: 'addition', content: revisedLines[ri], lineNumber: ri + 1 });
      ri++;
    } else {
      break;
    }
  }

  return diff;
}

function longestCommonSubsequence(a: string[], b: string[]): string[] {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const result: string[] = [];
  let i = m, j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      result.unshift(a[i - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  return result;
}

export function formatDiffAsText(diff: DiffEntry[]): string {
  return diff.map(entry => {
    switch (entry.type) {
      case 'addition': return `+ ${entry.content}`;
      case 'deletion': return `- ${entry.content}`;
      case 'unchanged': return `  ${entry.content}`;
    }
  }).join('\n');
}

export function computeChangePercentage(original: string, revised: string): number {
  const diff = computeDiff(original, revised);
  const totalLines = diff.length;
  if (totalLines === 0) return 0;
  const changedLines = diff.filter(d => d.type !== 'unchanged').length;
  return Math.round((changedLines / totalLines) * 100);
}
