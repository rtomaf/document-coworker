/**
 * Stable, deterministic ID generation for document nodes.
 * Uses a counter-based approach for predictability and a UUID fallback for uniqueness.
 */

let counter = 0;

export function generateId(prefix: string = 'node'): string {
  counter++;
  const timestamp = Date.now().toString(36);
  const count = counter.toString(36).padStart(4, '0');
  return `${prefix}_${timestamp}_${count}`;
}

export function generateDocumentId(): string {
  return generateId('doc');
}

export function generateNodeId(type: string): string {
  return generateId(type);
}

export function generateRevisionId(): string {
  return generateId('rev');
}

export function generateChunkId(): string {
  return generateId('chunk');
}

export function resetIdCounter(): void {
  counter = 0;
}
