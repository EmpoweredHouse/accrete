/**
 * T041: Unit tests for slugify utility
 */

import { describe, it, expect } from 'vitest';
import {
  slugify,
  generateFilename,
  extractNumberFromFilename,
} from '../../src/utils/slugify.js';

describe('slugify', () => {
  it('converts to lowercase', () => {
    expect(slugify('Hello World')).toBe('hello-world');
  });

  it('replaces spaces with hyphens', () => {
    expect(slugify('use postgresql database')).toBe('use-postgresql-database');
  });

  it('removes special characters', () => {
    expect(slugify('Hello, World! How are you?')).toBe('hello-world-how-are-you');
  });

  it('collapses multiple hyphens', () => {
    expect(slugify('hello---world')).toBe('hello-world');
    expect(slugify('hello - - world')).toBe('hello-world');
  });

  it('trims leading and trailing hyphens', () => {
    expect(slugify('-hello-world-')).toBe('hello-world');
    expect(slugify('  hello world  ')).toBe('hello-world');
  });

  it('handles numbers', () => {
    expect(slugify('Version 2.0 Release')).toBe('version-20-release');
  });

  it('handles empty string', () => {
    expect(slugify('')).toBe('');
  });

  it('handles only special characters', () => {
    expect(slugify('!@#$%')).toBe('');
  });
});

describe('generateFilename', () => {
  it('generates correct filename format', () => {
    expect(generateFilename('adr', 1, 'Use PostgreSQL')).toBe(
      'ADR-001-use-postgresql.md'
    );
  });

  it('pads number with leading zeros', () => {
    expect(generateFilename('pdr', 42, 'Feature Decision')).toBe(
      'PDR-042-feature-decision.md'
    );
  });

  it('handles three-digit numbers', () => {
    expect(generateFilename('sdr', 100, 'Strategy')).toBe(
      'SDR-100-strategy.md'
    );
  });

  it('uppercases the type prefix', () => {
    expect(generateFilename('adr', 1, 'Test')).toMatch(/^ADR-/);
    expect(generateFilename('pdr', 1, 'Test')).toMatch(/^PDR-/);
    expect(generateFilename('sdr', 1, 'Test')).toMatch(/^SDR-/);
  });
});

describe('extractNumberFromFilename', () => {
  it('extracts number from ADR filename', () => {
    expect(extractNumberFromFilename('ADR-001-use-postgresql.md')).toBe(1);
  });

  it('extracts number from PDR filename', () => {
    expect(extractNumberFromFilename('PDR-042-feature-decision.md')).toBe(42);
  });

  it('extracts number from SDR filename', () => {
    expect(extractNumberFromFilename('SDR-100-strategy.md')).toBe(100);
  });

  it('handles lowercase filenames', () => {
    expect(extractNumberFromFilename('adr-001-test.md')).toBe(1);
  });

  it('returns null for invalid filenames', () => {
    expect(extractNumberFromFilename('invalid.md')).toBeNull();
    expect(extractNumberFromFilename('README.md')).toBeNull();
    expect(extractNumberFromFilename('.gitkeep')).toBeNull();
  });

  it('returns null for non-markdown files', () => {
    expect(extractNumberFromFilename('ADR-001-test.txt')).toBeNull();
  });
});
