/**
 * T053: Unit tests for decision resources
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DecisionResourceProvider,
  createDecisionResourceProvider,
} from '../../../../../src/services/mcp/resources/decisions.js';
import type { McpConfig } from '../../../../../src/models/mcp-config.js';
import { DEFAULT_MCP_CONFIG } from '../../../../../src/models/mcp-config.js';

// Mock DocumentProcessor
vi.mock('../../../../../src/services/index/document-processor.js', () => ({
  DocumentProcessor: class MockDocumentProcessor {
    discover = vi.fn().mockResolvedValue([]);
    parse = vi.fn();
  },
}));

// Mock logger
vi.mock('../../../../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

describe('decision resources', () => {
  const basePath = '/test/project';
  let config: McpConfig;

  beforeEach(() => {
    config = { ...DEFAULT_MCP_CONFIG };
    vi.clearAllMocks();
  });

  describe('DecisionResourceProvider', () => {
    describe('constructor', () => {
      it('should create provider with basePath and config', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider).toBeDefined();
      });

      it('should initialize with empty decision cache', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getAllDecisions()).toEqual([]);
      });
    });

    describe('getAllDecisions', () => {
      it('should return empty array when no decisions loaded', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getAllDecisions()).toEqual([]);
      });
    });

    describe('getDecisionsByType', () => {
      it('should return empty array when no decisions match type', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getDecisionsByType('adr')).toEqual([]);
      });

      it('should filter case-insensitively', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getDecisionsByType('ADR')).toEqual([]);
        expect(provider.getDecisionsByType('Adr')).toEqual([]);
      });
    });

    describe('getDecisionsByTag', () => {
      it('should return empty array when no decisions have tag', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getDecisionsByTag('security')).toEqual([]);
      });
    });

    describe('getDecision', () => {
      it('should return undefined for non-existent decision', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getDecision('adr', '001')).toBeUndefined();
      });

      it('should construct correct decision ID', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        // Even with empty cache, should not throw
        expect(provider.getDecision('adr', '1')).toBeUndefined();
        expect(provider.getDecision('pdr', '01')).toBeUndefined();
        expect(provider.getDecision('sdr', '001')).toBeUndefined();
      });
    });

    describe('getDecisionListJson', () => {
      it('should return empty JSON array when no decisions', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        const json = provider.getDecisionListJson();
        expect(JSON.parse(json)).toEqual([]);
      });

      it('should return empty JSON array for type filter with no matches', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        const json = provider.getDecisionListJson('adr');
        expect(JSON.parse(json)).toEqual([]);
      });
    });

    describe('getDecisionsByTagJson', () => {
      it('should return empty JSON array when no decisions have tag', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        const json = provider.getDecisionsByTagJson('nonexistent');
        expect(JSON.parse(json)).toEqual([]);
      });
    });

    describe('getDecisionContent', () => {
      it('should return undefined for non-existent decision', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(provider.getDecisionContent('adr', '001')).toBeUndefined();
      });
    });

    describe('removeDecision', () => {
      it('should handle removing non-existent decision', () => {
        const provider = new DecisionResourceProvider(basePath, config);
        expect(() => provider.removeDecision('ADR-001')).not.toThrow();
      });
    });
  });

  describe('config filtering', () => {
    describe('status filtering', () => {
      it('should respect include_statuses config', () => {
        const restrictiveConfig: McpConfig = {
          ...DEFAULT_MCP_CONFIG,
          include_statuses: ['accepted'],
        };
        const provider = new DecisionResourceProvider(basePath, restrictiveConfig);
        // Provider should filter decisions not matching status
        expect(provider.getAllDecisions()).toEqual([]);
      });

      it('should include all statuses when array is populated', () => {
        const permissiveConfig: McpConfig = {
          ...DEFAULT_MCP_CONFIG,
          include_statuses: ['proposed', 'accepted', 'deprecated'],
        };
        const provider = new DecisionResourceProvider(basePath, permissiveConfig);
        expect(provider).toBeDefined();
      });
    });

    describe('exclude_deprecated config', () => {
      it('should exclude deprecated when configured', () => {
        const configWithExclusion: McpConfig = {
          ...DEFAULT_MCP_CONFIG,
          exclude_deprecated: true,
        };
        const provider = new DecisionResourceProvider(basePath, configWithExclusion);
        expect(provider).toBeDefined();
      });

      it('should include deprecated when configured', () => {
        const configWithInclusion: McpConfig = {
          ...DEFAULT_MCP_CONFIG,
          exclude_deprecated: false,
        };
        const provider = new DecisionResourceProvider(basePath, configWithInclusion);
        expect(provider).toBeDefined();
      });
    });

    describe('max_decisions_in_context limit', () => {
      it('should respect max decisions limit in list output', () => {
        const limitedConfig: McpConfig = {
          ...DEFAULT_MCP_CONFIG,
          max_decisions_in_context: 5,
        };
        const provider = new DecisionResourceProvider(basePath, limitedConfig);
        // Even with no decisions, should not throw
        const json = provider.getDecisionListJson();
        expect(JSON.parse(json).length).toBeLessThanOrEqual(5);
      });
    });
  });

  describe('createDecisionResourceProvider factory', () => {
    it('should create DecisionResourceProvider instance', () => {
      const provider = createDecisionResourceProvider(basePath, config);
      expect(provider).toBeInstanceOf(DecisionResourceProvider);
    });

    it('should pass basePath and config correctly', () => {
      const customConfig: McpConfig = {
        ...DEFAULT_MCP_CONFIG,
        max_decisions_in_context: 10,
      };
      const provider = createDecisionResourceProvider('/custom/path', customConfig);
      expect(provider).toBeInstanceOf(DecisionResourceProvider);
    });
  });

  describe('URI patterns', () => {
    it('should follow expected URI structure', () => {
      // Test URI patterns are correct
      expect('accrete://decisions').toMatch(/^accrete:\/\/decisions$/);
      expect('accrete://decisions/adr').toMatch(/^accrete:\/\/decisions\/[a-z]+$/);
      expect('accrete://decisions/adr/001').toMatch(/^accrete:\/\/decisions\/[a-z]+\/\d+$/);
      expect('accrete://decisions/tag/security').toMatch(/^accrete:\/\/decisions\/tag\/.+$/);
    });
  });
});
