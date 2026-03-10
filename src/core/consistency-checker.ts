/**
 * Consistency checker — scans document for terminology, numbering, tone,
 * and content consistency issues.
 */

import { DocumentModel } from './document-model';
import { DocumentNode } from '../types/document';

export type IssueType =
  | 'terminology_inconsistency'
  | 'numbering_inconsistency'
  | 'tone_inconsistency'
  | 'repeated_claim'
  | 'contradiction'
  | 'duplicated_content'
  | 'missing_reference'
  | 'style_violation';

export type IssueSeverity = 'low' | 'medium' | 'high';

export interface ConsistencyIssue {
  id: string;
  type: IssueType;
  severity: IssueSeverity;
  sectionId: string;
  sectionTitle: string;
  description: string;
  context: string;
  suggestion?: string;
  relatedSectionIds?: string[];
}

export interface ConsistencyReport {
  documentId: string;
  timestamp: string;
  totalIssues: number;
  issuesByType: Record<IssueType, number>;
  issuesBySeverity: Record<IssueSeverity, number>;
  issues: ConsistencyIssue[];
}

export class ConsistencyChecker {
  private model: DocumentModel;
  private issueCounter = 0;

  constructor(model: DocumentModel) {
    this.model = model;
  }

  runFullCheck(documentId: string): ConsistencyReport {
    const doc = this.model.getDocument(documentId);
    if (!doc) {
      return this.emptyReport(documentId);
    }

    const issues: ConsistencyIssue[] = [];
    const contentNodes = Array.from(doc.nodes.values()).filter(n => n.content.trim());

    issues.push(...this.checkTerminologyConsistency(documentId, contentNodes));
    issues.push(...this.checkNumberingConsistency(documentId));
    issues.push(...this.checkDuplicatedContent(documentId, contentNodes));
    issues.push(...this.checkMissingReferences(documentId, contentNodes));
    issues.push(...this.checkStyleGuideViolations(documentId, contentNodes));

    return this.buildReport(documentId, issues);
  }

  checkChangedSections(documentId: string, sectionIds: string[]): ConsistencyReport {
    const doc = this.model.getDocument(documentId);
    if (!doc) return this.emptyReport(documentId);

    const changedNodes = sectionIds
      .map(id => doc.nodes.get(id))
      .filter((n): n is DocumentNode => n !== undefined && n.content.trim().length > 0);

    const allNodes = Array.from(doc.nodes.values()).filter(n => n.content.trim());
    const issues: ConsistencyIssue[] = [];

    // Check changed sections against all content
    issues.push(...this.checkTerminologyConsistency(documentId, allNodes, changedNodes));
    issues.push(...this.checkDuplicatedContent(documentId, allNodes, changedNodes));

    return this.buildReport(documentId, issues);
  }

  private checkTerminologyConsistency(
    documentId: string,
    allNodes: DocumentNode[],
    focusNodes?: DocumentNode[]
  ): ConsistencyIssue[] {
    const issues: ConsistencyIssue[] = [];
    const doc = this.model.getDocument(documentId);
    if (!doc) return issues;

    // Build term frequency map
    const termVariants = new Map<string, Map<string, string[]>>(); // normalized -> { variant -> [sectionIds] }

    const nodesToScan = focusNodes ?? allNodes;

    for (const node of allNodes) {
      const words = node.content.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) ?? [];
      for (const word of words) {
        const normalized = word.toLowerCase();
        if (!termVariants.has(normalized)) {
          termVariants.set(normalized, new Map());
        }
        const variants = termVariants.get(normalized)!;
        if (!variants.has(word)) {
          variants.set(word, []);
        }
        variants.get(word)!.push(node.id);
      }
    }

    // Find terms with multiple variants
    for (const [_normalized, variants] of termVariants) {
      if (variants.size > 1) {
        const variantList = Array.from(variants.keys());
        // Only report if a focus node is involved
        if (focusNodes) {
          const focusIds = new Set(focusNodes.map(n => n.id));
          const involvesFocus = Array.from(variants.values()).some(
            sectionIds => sectionIds.some(id => focusIds.has(id))
          );
          if (!involvesFocus) continue;
        }

        const allSections = new Set(Array.from(variants.values()).flat());
        for (const sectionId of allSections) {
          const node = doc.nodes.get(sectionId);
          if (!node) continue;
          if (nodesToScan.length > 0 && !nodesToScan.some(n => n.id === sectionId)) continue;

          issues.push({
            id: this.nextIssueId(),
            type: 'terminology_inconsistency',
            severity: 'medium',
            sectionId,
            sectionTitle: node.title,
            description: `Inconsistent term usage: "${variantList.join('", "')}"`,
            context: `Found in section "${node.title}"`,
            suggestion: `Standardize to one variant: "${variantList[0]}"`,
            relatedSectionIds: Array.from(allSections),
          });
          break; // One issue per term group
        }
      }
    }

    // Check locked terminology from glossary
    if (doc.glossary.length > 0) {
      const lockedTerms = doc.glossary.filter(g => g.lockedTerminology);
      for (const term of lockedTerms) {
        for (const node of nodesToScan) {
          if (term.aliases) {
            for (const alias of term.aliases) {
              if (node.content.includes(alias) && alias !== term.term) {
                issues.push({
                  id: this.nextIssueId(),
                  type: 'terminology_inconsistency',
                  severity: 'high',
                  sectionId: node.id,
                  sectionTitle: node.title,
                  description: `Locked term violation: "${alias}" should be "${term.term}"`,
                  context: `Found in section "${node.title}"`,
                  suggestion: `Replace "${alias}" with "${term.term}"`,
                });
              }
            }
          }
        }
      }
    }

    return issues;
  }

  private checkNumberingConsistency(documentId: string): ConsistencyIssue[] {
    const issues: ConsistencyIssue[] = [];
    const doc = this.model.getDocument(documentId);
    if (!doc) return issues;

    const root = doc.nodes.get(doc.rootId);
    if (!root) return issues;

    this.checkChildNumbering(doc, root, issues);
    return issues;
  }

  private checkChildNumbering(doc: import('../types/document').Document, parent: DocumentNode, issues: ConsistencyIssue[]): void {
    const children = parent.children
      .map(id => doc.nodes.get(id))
      .filter((n): n is DocumentNode => n !== undefined);

    let expectedNumber = 1;
    for (const child of children) {
      if (child.numbering) {
        const parts = child.numbering.split('.');
        const lastNum = parseInt(parts[parts.length - 1]);
        if (!isNaN(lastNum) && lastNum !== expectedNumber) {
          issues.push({
            id: this.nextIssueId(),
            type: 'numbering_inconsistency',
            severity: 'medium',
            sectionId: child.id,
            sectionTitle: child.title,
            description: `Expected numbering "${parent.numbering ? parent.numbering + '.' : ''}${expectedNumber}" but found "${child.numbering}"`,
            context: `In section "${child.title}"`,
            suggestion: `Update numbering to maintain sequence`,
          });
        }
        expectedNumber = lastNum + 1;
      } else {
        expectedNumber++;
      }

      this.checkChildNumbering(doc, child, issues);
    }
  }

  private checkDuplicatedContent(
    documentId: string,
    allNodes: DocumentNode[],
    focusNodes?: DocumentNode[]
  ): ConsistencyIssue[] {
    const issues: ConsistencyIssue[] = [];
    const nodesToCheck = focusNodes ?? allNodes;

    // Simple sentence-level duplication check
    const sentenceMap = new Map<string, string[]>(); // normalized sentence -> [sectionIds]

    for (const node of allNodes) {
      const sentences = node.content.match(/[^.!?]+[.!?]+/g) ?? [];
      for (const sentence of sentences) {
        const normalized = sentence.trim().toLowerCase().replace(/\s+/g, ' ');
        if (normalized.length < 30) continue; // Skip short sentences
        if (!sentenceMap.has(normalized)) {
          sentenceMap.set(normalized, []);
        }
        sentenceMap.get(normalized)!.push(node.id);
      }
    }

    for (const [sentence, sectionIds] of sentenceMap) {
      if (sectionIds.length <= 1) continue;
      const uniqueSections = [...new Set(sectionIds)];
      if (uniqueSections.length <= 1) continue;

      // Only report if a focus node is involved
      if (focusNodes) {
        const focusIds = new Set(focusNodes.map(n => n.id));
        if (!uniqueSections.some(id => focusIds.has(id))) continue;
      }

      const doc = this.model.getDocument(documentId);
      const firstNode = doc?.nodes.get(uniqueSections[0]);
      if (!firstNode) continue;

      issues.push({
        id: this.nextIssueId(),
        type: 'duplicated_content',
        severity: 'low',
        sectionId: uniqueSections[0],
        sectionTitle: firstNode.title,
        description: `Duplicated content found across ${uniqueSections.length} sections`,
        context: sentence.trim().substring(0, 80) + '...',
        suggestion: 'Consider consolidating or removing duplicate content',
        relatedSectionIds: uniqueSections,
      });
    }

    return issues;
  }

  private checkMissingReferences(documentId: string, nodes: DocumentNode[]): ConsistencyIssue[] {
    const issues: ConsistencyIssue[] = [];

    for (const node of nodes) {
      // Check for reference placeholders
      const placeholders = node.content.match(/\[REFERENCE NEEDED\]|\[REF\]|\[CITATION NEEDED\]|\[TODO:?\s*reference\]/gi);
      if (placeholders) {
        issues.push({
          id: this.nextIssueId(),
          type: 'missing_reference',
          severity: 'medium',
          sectionId: node.id,
          sectionTitle: node.title,
          description: `${placeholders.length} missing reference(s) found`,
          context: `In section "${node.title}"`,
          suggestion: 'Add proper references or citations',
        });
      }

      // Check for "see chapter/section X" references that point to non-existent targets
      const crossRefs = node.content.match(/(?:see|refer to|as discussed in)\s+(?:chapter|section)\s+(\d+(?:\.\d+)*)/gi);
      if (crossRefs) {
        for (const ref of crossRefs) {
          const match = ref.match(/(\d+(?:\.\d+)*)/);
          if (match) {
            const target = this.model.findNodeByNumbering(documentId, match[1]);
            if (!target) {
              issues.push({
                id: this.nextIssueId(),
                type: 'missing_reference',
                severity: 'high',
                sectionId: node.id,
                sectionTitle: node.title,
                description: `Cross-reference to section ${match[1]} which does not exist`,
                context: ref,
                suggestion: 'Verify the referenced section exists or update the reference',
              });
            }
          }
        }
      }
    }

    return issues;
  }

  private checkStyleGuideViolations(documentId: string, nodes: DocumentNode[]): ConsistencyIssue[] {
    const issues: ConsistencyIssue[] = [];
    const doc = this.model.getDocument(documentId);
    if (!doc?.styleGuide) return issues;

    const { formality } = doc.styleGuide;

    if (formality === 'formal' || formality === 'academic') {
      for (const node of nodes) {
        // Check for informal language markers
        const informalPatterns = [
          /\bdon't\b/gi, /\bcan't\b/gi, /\bwon't\b/gi, /\bisn't\b/gi,
          /\baren't\b/gi, /\bdidn't\b/gi, /\bdoesn't\b/gi, /\bshouldn't\b/gi,
          /\bwouldn't\b/gi, /\bcouldn't\b/gi, /\blet's\b/gi,
        ];

        let contractionCount = 0;
        for (const pattern of informalPatterns) {
          const matches = node.content.match(pattern);
          if (matches) contractionCount += matches.length;
        }

        if (contractionCount > 0) {
          issues.push({
            id: this.nextIssueId(),
            type: 'style_violation',
            severity: 'low',
            sectionId: node.id,
            sectionTitle: node.title,
            description: `${contractionCount} contraction(s) found in ${formality} document`,
            context: `In section "${node.title}"`,
            suggestion: `Replace contractions with full forms for ${formality} tone`,
          });
        }
      }
    }

    return issues;
  }

  private nextIssueId(): string {
    this.issueCounter++;
    return `issue_${this.issueCounter}`;
  }

  private emptyReport(documentId: string): ConsistencyReport {
    return {
      documentId,
      timestamp: new Date().toISOString(),
      totalIssues: 0,
      issuesByType: {
        terminology_inconsistency: 0,
        numbering_inconsistency: 0,
        tone_inconsistency: 0,
        repeated_claim: 0,
        contradiction: 0,
        duplicated_content: 0,
        missing_reference: 0,
        style_violation: 0,
      },
      issuesBySeverity: { low: 0, medium: 0, high: 0 },
      issues: [],
    };
  }

  private buildReport(documentId: string, issues: ConsistencyIssue[]): ConsistencyReport {
    const issuesByType: Record<IssueType, number> = {
      terminology_inconsistency: 0,
      numbering_inconsistency: 0,
      tone_inconsistency: 0,
      repeated_claim: 0,
      contradiction: 0,
      duplicated_content: 0,
      missing_reference: 0,
      style_violation: 0,
    };
    const issuesBySeverity: Record<IssueSeverity, number> = { low: 0, medium: 0, high: 0 };

    for (const issue of issues) {
      issuesByType[issue.type] = (issuesByType[issue.type] ?? 0) + 1;
      issuesBySeverity[issue.severity]++;
    }

    return {
      documentId,
      timestamp: new Date().toISOString(),
      totalIssues: issues.length,
      issuesByType,
      issuesBySeverity,
      issues,
    };
  }
}
