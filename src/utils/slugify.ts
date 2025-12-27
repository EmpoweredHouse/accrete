/**
 * T013: Title-to-slug conversion utility
 *
 * Converts decision titles to filesystem-safe slugs:
 * 1. Convert to lowercase
 * 2. Replace spaces with hyphens
 * 3. Remove all characters except: a-z, 0-9, hyphen
 * 4. Collapse multiple hyphens to single hyphen
 * 5. Trim leading/trailing hyphens
 */

/**
 * Convert a title to a kebab-case slug for use in filenames
 *
 * @example
 * slugify("Use PostgreSQL") // "use-postgresql"
 * slugify("API Design v2.0") // "api-design-v20"
 * slugify("Why we chose React!") // "why-we-chose-react"
 * slugify("OAuth2/OIDC Integration") // "oauth2oidc-integration"
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()                     // Step 1: lowercase
    .replace(/\s+/g, '-')              // Step 2: spaces to hyphens
    .replace(/[^a-z0-9-]/g, '')        // Step 3: remove special chars
    .replace(/-+/g, '-')               // Step 4: collapse multiple hyphens
    .replace(/^-+|-+$/g, '');          // Step 5: trim leading/trailing hyphens
}

/**
 * Generate a decision filename from type, number, and title
 * Format: {TYPE}-{NNN}-{slug}.md
 *
 * @example
 * generateFilename('adr', 1, 'Use PostgreSQL') // "ADR-001-use-postgresql.md"
 */
export function generateFilename(
  type: string,
  number: number,
  title: string
): string {
  const prefix = type.toUpperCase();
  const paddedNumber = number.toString().padStart(3, '0');
  const slug = slugify(title);
  return `${prefix}-${paddedNumber}-${slug}.md`;
}

/**
 * Extract the decision number from a filename
 * Returns null if the filename doesn't match the expected pattern
 *
 * @example
 * extractNumberFromFilename('ADR-001-use-postgresql.md') // 1
 * extractNumberFromFilename('PDR-042-feature-flags.md') // 42
 * extractNumberFromFilename('invalid.md') // null
 */
export function extractNumberFromFilename(filename: string): number | null {
  // Pattern: TYPE-NNN-slug.md where TYPE is letters (case-insensitive), NNN is digits
  const match = filename.match(/^[A-Za-z]+-(\d+)-.*\.md$/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return null;
}
