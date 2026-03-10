/**
 * Input validation utilities for tools and core operations.
 */

export function validateRequired(params: Record<string, unknown>, required: string[]): string | null {
  for (const key of required) {
    if (params[key] === undefined || params[key] === null) {
      return `Missing required parameter: ${key}`;
    }
  }
  return null;
}

export function validateString(value: unknown, name: string, minLength = 0, maxLength = Infinity): string | null {
  if (typeof value !== 'string') {
    return `${name} must be a string`;
  }
  if (value.length < minLength) {
    return `${name} must be at least ${minLength} characters`;
  }
  if (value.length > maxLength) {
    return `${name} must be at most ${maxLength} characters`;
  }
  return null;
}

export function validateEnum(value: unknown, name: string, allowed: string[]): string | null {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    return `${name} must be one of: ${allowed.join(', ')}`;
  }
  return null;
}

export function validateDocumentId(id: unknown): string | null {
  if (typeof id !== 'string' || !id.startsWith('doc_')) {
    return 'Invalid document ID format';
  }
  return null;
}

export function validateNodeId(id: unknown): string | null {
  if (typeof id !== 'string' || id.length === 0) {
    return 'Invalid node ID';
  }
  return null;
}

export function validatePositiveNumber(value: unknown, name: string): string | null {
  if (typeof value !== 'number' || value <= 0) {
    return `${name} must be a positive number`;
  }
  return null;
}
