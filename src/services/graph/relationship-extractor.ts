/**
 * T014-T019: RelationshipExtractor service
 *
 * Extracts relationships between decisions from markdown content.
 * - T015: SUPERSEDES from frontmatter
 * - T016: RELATES_TO from Related Decisions section
 * - T017: REFERENCES from inline markdown links
 * - T018: ENABLES inference from cross-type references
 * - T019: Dangling reference detection
 */

import type { DecisionRecord } from '../../models/decision-record.js';
import type { Relationship, RelationshipType, RelationshipSource } from '../../models/relationship.js';
import { canEnable } from '../../models/relationship.js';

/**
 * Decision ID pattern: TYPE-NNN (e.g., ADR-001, PDR-12, SDR-1)
 */
const DECISION_ID_PATTERN = /\b(ADR|PDR|SDR)-(\d{1,3})\b/gi;

/**
 * Markdown link pattern: [text](url)
 */
const MARKDOWN_LINK_PATTERN = /\[([^\]]+)\]\(([^)]+)\)/g;

/**
 * Related Decisions section header pattern
 */
const RELATED_SECTION_PATTERN = /^#{1,3}\s+Related\s+Decisions?\s*$/im;

/**
 * Interface for RelationshipExtractor
 */
export interface IRelationshipExtractor {
  /**
   * Extract all relationships from a single decision
   */
  extractFromDecision(decision: DecisionRecord): Relationship[];

  /**
   * Extract all relationships from multiple decisions
   */
  extractAll(decisions: DecisionRecord[]): Relationship[];

  /**
   * Find references to non-existent decisions
   */
  findDanglingReferences(relationships: Relationship[], knownIds: Set<string>): Relationship[];
}

/**
 * RelationshipExtractor implementation
 */
export class RelationshipExtractor implements IRelationshipExtractor {
  /**
   * Extract all relationships from a single decision
   */
  extractFromDecision(decision: DecisionRecord): Relationship[] {
    const relationships: Relationship[] = [];

    // T015: Extract SUPERSEDES from frontmatter
    const supersedes = this.extractSupersedes(decision);
    relationships.push(...supersedes);

    // T016: Extract RELATES_TO from Related Decisions section
    const relatesTo = this.extractRelatesTo(decision);
    relationships.push(...relatesTo);

    // Track IDs already in RELATES_TO to avoid duplicating them as REFERENCES
    const relatedIds = new Set(relatesTo.map(r => r.to));

    // T017: Extract REFERENCES from inline markdown links
    const references = this.extractReferences(decision, relatedIds);
    relationships.push(...references);

    // T018: Infer ENABLES from cross-type references
    const enables = this.extractEnables(decision, [...relatesTo, ...references]);
    relationships.push(...enables);

    return relationships;
  }

  /**
   * Extract all relationships from multiple decisions
   */
  extractAll(decisions: DecisionRecord[]): Relationship[] {
    const allRelationships: Relationship[] = [];
    const seen = new Set<string>();

    for (const decision of decisions) {
      const relationships = this.extractFromDecision(decision);
      for (const rel of relationships) {
        // Deduplicate by type-from-to key
        const key = `${rel.type}:${rel.from}:${rel.to}`;
        if (!seen.has(key)) {
          seen.add(key);
          allRelationships.push(rel);
        }
      }
    }

    return allRelationships;
  }

  /**
   * T019: Find references to non-existent decisions
   */
  findDanglingReferences(relationships: Relationship[], knownIds: Set<string>): Relationship[] {
    return relationships.filter(rel => !knownIds.has(rel.to));
  }

  /**
   * T015: Extract SUPERSEDES from frontmatter supersedes field
   */
  private extractSupersedes(decision: DecisionRecord): Relationship[] {
    if (!decision.supersedes) {
      return [];
    }

    const targetId = this.normalizeId(decision.supersedes);
    if (!targetId) {
      return [];
    }

    return [{
      type: 'SUPERSEDES' as RelationshipType,
      from: decision.id,
      to: targetId,
      source: 'frontmatter' as RelationshipSource,
    }];
  }

  /**
   * T016: Extract RELATES_TO from Related Decisions section
   */
  private extractRelatesTo(decision: DecisionRecord): Relationship[] {
    const relationships: Relationship[] = [];
    const content = decision.content;

    // Find Related Decisions section
    const sectionMatch = content.match(RELATED_SECTION_PATTERN);
    if (!sectionMatch) {
      return relationships;
    }

    const sectionStart = sectionMatch.index! + sectionMatch[0].length;

    // Find the next section header after Related Decisions
    const afterSection = content.substring(sectionStart);
    const nextSectionMatch = afterSection.match(/^#{1,6}\s+.+$/m);
    const sectionEnd = nextSectionMatch ? sectionStart + nextSectionMatch.index! : content.length;

    // Extract section content
    const sectionContent = content.substring(sectionStart, sectionEnd);

    // Find all decision IDs in this section
    const ids = this.extractDecisionIds(sectionContent);
    const seen = new Set<string>();

    for (const id of ids) {
      if (id !== decision.id && !seen.has(id)) {
        seen.add(id);
        relationships.push({
          type: 'RELATES_TO' as RelationshipType,
          from: decision.id,
          to: id,
          source: 'related_section' as RelationshipSource,
        });
      }
    }

    return relationships;
  }

  /**
   * T017: Extract REFERENCES from inline markdown links
   */
  private extractReferences(decision: DecisionRecord, excludeIds: Set<string>): Relationship[] {
    const relationships: Relationship[] = [];
    const content = decision.content;

    // Find Related Decisions section boundaries to exclude
    let excludeStart = -1;
    let excludeEnd = -1;
    const sectionMatch = content.match(RELATED_SECTION_PATTERN);
    if (sectionMatch) {
      excludeStart = sectionMatch.index!;
      const afterSection = content.substring(excludeStart + sectionMatch[0].length);
      const nextSectionMatch = afterSection.match(/^#{1,6}\s+.+$/m);
      excludeEnd = nextSectionMatch
        ? excludeStart + sectionMatch[0].length + nextSectionMatch.index!
        : content.length;
    }

    // Extract all decision IDs from content (outside Related Decisions section)
    const seen = new Set<string>();

    // Process markdown links
    let match;
    const linkPattern = new RegExp(MARKDOWN_LINK_PATTERN.source, 'g');
    while ((match = linkPattern.exec(content)) !== null) {
      const matchStart = match.index;

      // Skip if inside Related Decisions section
      if (excludeStart !== -1 && matchStart >= excludeStart && matchStart < excludeEnd) {
        continue;
      }

      const linkText = match[1];
      const linkUrl = match[2];

      // Extract decision ID from link text or URL
      const idsFromText = this.extractDecisionIds(linkText);
      const idsFromUrl = this.extractDecisionIds(linkUrl);
      const allIds = [...idsFromText, ...idsFromUrl];

      for (const id of allIds) {
        if (id !== decision.id && !seen.has(id)) {
          seen.add(id);
          relationships.push({
            type: 'REFERENCES' as RelationshipType,
            from: decision.id,
            to: id,
            source: 'content' as RelationshipSource,
          });
        }
      }
    }

    // Also look for bare decision IDs in content (not in links)
    const bareIds = this.extractDecisionIds(content);
    for (const id of bareIds) {
      if (id !== decision.id && !seen.has(id) && !excludeIds.has(id)) {
        // Only add if not already found in links
        // Check if this ID appears outside of any markdown link
        const linkContentPattern = new RegExp(`\\[[^\\]]*${id}[^\\]]*\\]\\([^)]*\\)`, 'gi');
        const contentWithoutLinks = content.replace(linkContentPattern, '');
        if (contentWithoutLinks.match(new RegExp(`\\b${id}\\b`, 'i'))) {
          seen.add(id);
          // Don't add bare IDs as references - only linked IDs count
        }
      }
    }

    return relationships;
  }

  /**
   * T018: Infer ENABLES from cross-type references
   *
   * When a lower-hierarchy decision references a higher-hierarchy one:
   * - ADR references PDR → PDR ENABLES ADR
   * - ADR references SDR → SDR ENABLES ADR
   * - PDR references SDR → SDR ENABLES PDR
   */
  private extractEnables(decision: DecisionRecord, references: Relationship[]): Relationship[] {
    const relationships: Relationship[] = [];
    const sourceType = decision.type.toLowerCase();
    const seen = new Set<string>();

    for (const ref of references) {
      // Extract target type from target ID (e.g., "PDR-001" → "pdr")
      const targetMatch = ref.to.match(/^(ADR|PDR|SDR)-/i);
      if (!targetMatch) continue;

      const targetType = targetMatch[1].toLowerCase();

      // Check if target can enable source (target is higher in hierarchy)
      if (canEnable(targetType, sourceType)) {
        const key = `${ref.to}:${decision.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          relationships.push({
            type: 'ENABLES' as RelationshipType,
            from: ref.to,       // Higher hierarchy decision
            to: decision.id,    // Lower hierarchy decision
            source: ref.source, // Same source as the reference
          });
        }
      }
    }

    return relationships;
  }

  /**
   * Extract all decision IDs from text
   */
  private extractDecisionIds(text: string): string[] {
    const ids: string[] = [];
    const pattern = new RegExp(DECISION_ID_PATTERN.source, 'gi');
    let match;

    while ((match = pattern.exec(text)) !== null) {
      const normalized = this.normalizeId(`${match[1]}-${match[2]}`);
      if (normalized) {
        ids.push(normalized);
      }
    }

    return ids;
  }

  /**
   * Normalize decision ID to standard format (TYPE-NNN)
   */
  private normalizeId(id: string): string | null {
    const match = id.match(/^(ADR|PDR|SDR)-(\d{1,3})$/i);
    if (!match) {
      return null;
    }

    const type = match[1].toUpperCase();
    const number = match[2].padStart(3, '0');
    return `${type}-${number}`;
  }
}
