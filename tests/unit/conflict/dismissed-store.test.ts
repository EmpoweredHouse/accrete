/**
 * Tests for DismissedStore
 *
 * Feature: 006-decision-conflict-detection
 * Task: T011
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DismissedStore } from '../../../src/services/conflict/dismissed-store.js';
import type { DismissedConflict } from '../../../src/models/conflict.js';

// Mock the filesystem module
vi.mock('../../../src/services/filesystem.js', () => ({
  exists: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
  resolvePath: vi.fn((...segments: string[]) => segments.join('/')),
}));

// Import mocked module
import * as fs from '../../../src/services/filesystem.js';

// Helper to create a mock dismissed conflict
const createMockDismissed = (overrides: Partial<DismissedConflict> = {}): DismissedConflict => ({
  id: 'conflict-semantic-abc123',
  type: 'semantic',
  decisions: ['ADR-001', 'ADR-005'],
  dismissedAt: new Date('2026-01-14T10:30:00Z'),
  justification: 'Different contexts - ADR-001 applies to legacy system',
  ...overrides,
});

describe('DismissedStore', () => {
  let store: DismissedStore;

  beforeEach(() => {
    vi.clearAllMocks();
    store = new DismissedStore('/test/path');
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('load', () => {
    it('should return empty array when conflicts.yml does not exist', async () => {
      vi.mocked(fs.exists).mockResolvedValue(false);

      const result = await store.load();

      expect(result).toEqual([]);
      expect(fs.exists).toHaveBeenCalledWith('/test/path/.accrete/conflicts.yml');
    });

    it('should return empty array when file is empty or invalid', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('');

      const result = await store.load();

      expect(result).toEqual([]);
    });

    it('should load and parse dismissed conflicts from YAML', async () => {
      const yamlContent = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Different contexts"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(yamlContent);

      const result = await store.load();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('conflict-semantic-abc123');
      expect(result[0].type).toBe('semantic');
      expect(result[0].decisions).toEqual(['ADR-001', 'ADR-005']);
      expect(result[0].justification).toBe('Different contexts');
      expect(result[0].dismissedAt).toBeInstanceOf(Date);
    });

    it('should parse expiresAt date when present', async () => {
      const yamlContent = `
dismissed:
  - id: "conflict-scope-xyz789"
    type: "scope"
    decisions:
      - "PDR-001"
      - "PDR-002"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Intentional overlap"
    expiresAt: "2026-06-01T00:00:00.000Z"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(yamlContent);

      const result = await store.load();

      expect(result).toHaveLength(1);
      expect(result[0].expiresAt).toBeInstanceOf(Date);
      expect(result[0].expiresAt?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    });

    it('should cache results after first load', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('dismissed: []');

      await store.load();
      await store.load();
      await store.load();

      // Should only read file once
      expect(fs.readFile).toHaveBeenCalledTimes(1);
    });
  });

  describe('save', () => {
    it('should save a new dismissed conflict', async () => {
      vi.mocked(fs.exists).mockResolvedValue(false);
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      const dismissed = createMockDismissed();
      await store.save(dismissed);

      expect(fs.writeFile).toHaveBeenCalled();
      const [path, content] = vi.mocked(fs.writeFile).mock.calls[0];
      expect(path).toBe('/test/path/.accrete/conflicts.yml');
      expect(content).toContain('conflict-semantic-abc123');
      expect(content).toContain('ADR-001');
      expect(content).toContain('ADR-005');
    });

    it('should update existing dismissed conflict', async () => {
      const existingYaml = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Old reason"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      const updated = createMockDismissed({ justification: 'Updated reason' });
      await store.save(updated);

      const [, content] = vi.mocked(fs.writeFile).mock.calls[0];
      expect(content).toContain('Updated reason');
      expect(content).not.toContain('Old reason');
    });

    it('should add to existing dismissed conflicts', async () => {
      const existingYaml = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "First conflict"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      const newDismissed = createMockDismissed({
        id: 'conflict-status-def456',
        type: 'status',
        justification: 'Second conflict',
      });
      await store.save(newDismissed);

      const [, content] = vi.mocked(fs.writeFile).mock.calls[0];
      expect(content).toContain('conflict-semantic-abc123');
      expect(content).toContain('conflict-status-def456');
    });
  });

  describe('remove', () => {
    it('should return false when conflict not found', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('dismissed: []');

      const result = await store.remove('nonexistent-id');

      expect(result).toBe(false);
    });

    it('should remove dismissed conflict and return true', async () => {
      const existingYaml = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Test reason"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);
      vi.mocked(fs.writeFile).mockResolvedValue(undefined);

      const result = await store.remove('conflict-semantic-abc123');

      expect(result).toBe(true);
      expect(fs.writeFile).toHaveBeenCalled();
      const [, content] = vi.mocked(fs.writeFile).mock.calls[0];
      expect(content).not.toContain('conflict-semantic-abc123');
    });
  });

  describe('isDismissed', () => {
    it('should return false when conflict not in store', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('dismissed: []');

      const result = await store.isDismissed('nonexistent-id');

      expect(result).toBe(false);
    });

    it('should return true when conflict is dismissed', async () => {
      const existingYaml = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Test reason"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.isDismissed('conflict-semantic-abc123');

      expect(result).toBe(true);
    });

    it('should return false when dismissal has expired', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1); // Yesterday

      const existingYaml = `
dismissed:
  - id: "conflict-scope-xyz789"
    type: "scope"
    decisions:
      - "PDR-001"
      - "PDR-002"
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Temporary dismissal"
    expiresAt: "${pastDate.toISOString()}"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.isDismissed('conflict-scope-xyz789');

      expect(result).toBe(false);
    });

    it('should return true when dismissal has not expired', async () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30); // 30 days from now

      const existingYaml = `
dismissed:
  - id: "conflict-scope-xyz789"
    type: "scope"
    decisions:
      - "PDR-001"
      - "PDR-002"
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Temporary dismissal"
    expiresAt: "${futureDate.toISOString()}"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.isDismissed('conflict-scope-xyz789');

      expect(result).toBe(true);
    });
  });

  describe('get', () => {
    it('should return null when conflict not found', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('dismissed: []');

      const result = await store.get('nonexistent-id');

      expect(result).toBeNull();
    });

    it('should return dismissed conflict when found', async () => {
      const existingYaml = `
dismissed:
  - id: "conflict-semantic-abc123"
    type: "semantic"
    decisions:
      - "ADR-001"
      - "ADR-005"
    dismissedAt: "2026-01-14T10:30:00.000Z"
    justification: "Test reason"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.get('conflict-semantic-abc123');

      expect(result).not.toBeNull();
      expect(result?.id).toBe('conflict-semantic-abc123');
      expect(result?.type).toBe('semantic');
    });
  });

  describe('clearCache', () => {
    it('should clear cached data and force reload', async () => {
      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue('dismissed: []');

      await store.load();
      expect(fs.readFile).toHaveBeenCalledTimes(1);

      store.clearCache();

      await store.load();
      expect(fs.readFile).toHaveBeenCalledTimes(2);
    });
  });

  describe('getExpired', () => {
    it('should return only expired dismissals', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);

      const existingYaml = `
dismissed:
  - id: "conflict-expired"
    type: "scope"
    decisions: ["ADR-001"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Expired one"
    expiresAt: "${pastDate.toISOString()}"
  - id: "conflict-active"
    type: "semantic"
    decisions: ["ADR-002"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Active one"
    expiresAt: "${futureDate.toISOString()}"
  - id: "conflict-permanent"
    type: "status"
    decisions: ["ADR-003"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Permanent one"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.getExpired();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('conflict-expired');
    });
  });

  describe('getActive', () => {
    it('should return only non-expired dismissals', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);

      const existingYaml = `
dismissed:
  - id: "conflict-expired"
    type: "scope"
    decisions: ["ADR-001"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Expired one"
    expiresAt: "${pastDate.toISOString()}"
  - id: "conflict-active"
    type: "semantic"
    decisions: ["ADR-002"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Active one"
    expiresAt: "${futureDate.toISOString()}"
  - id: "conflict-permanent"
    type: "status"
    decisions: ["ADR-003"]
    dismissedAt: "2026-01-10T10:30:00.000Z"
    justification: "Permanent one"
`;

      vi.mocked(fs.exists).mockResolvedValue(true);
      vi.mocked(fs.readFile).mockResolvedValue(existingYaml);

      const result = await store.getActive();

      expect(result).toHaveLength(2);
      const ids = result.map(r => r.id);
      expect(ids).toContain('conflict-active');
      expect(ids).toContain('conflict-permanent');
      expect(ids).not.toContain('conflict-expired');
    });
  });
});
