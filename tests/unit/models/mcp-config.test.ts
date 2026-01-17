/**
 * T051: Unit tests for McpConfig model
 */

import { describe, it, expect } from 'vitest';
import {
  McpConfigSchema,
  McpConfigFileSchema,
  DEFAULT_MCP_CONFIG,
  MCP_CONFIG_FILE,
  MCP_ENV_PREFIX,
  MCP_ENV_VARS,
  parseConfig,
  mergeConfig,
  LogLevel,
  DecisionStatus,
  type McpConfig,
} from '../../../src/models/mcp-config.js';

describe('mcp-config model', () => {
  describe('DEFAULT_MCP_CONFIG', () => {
    it('should have info as default log level', () => {
      expect(DEFAULT_MCP_CONFIG.log_level).toBe('info');
    });

    it('should have 20 as default max decisions in context', () => {
      expect(DEFAULT_MCP_CONFIG.max_decisions_in_context).toBe(20);
    });

    it('should include only accepted statuses by default', () => {
      expect(DEFAULT_MCP_CONFIG.include_statuses).toEqual(['accepted']);
    });

    it('should exclude deprecated decisions by default', () => {
      expect(DEFAULT_MCP_CONFIG.exclude_deprecated).toBe(true);
    });

    it('should have watch enabled by default', () => {
      expect(DEFAULT_MCP_CONFIG.watch_enabled).toBe(true);
    });

    it('should have 500ms debounce by default', () => {
      expect(DEFAULT_MCP_CONFIG.watch_debounce_ms).toBe(500);
    });
  });

  describe('constants', () => {
    it('should have correct config file name', () => {
      expect(MCP_CONFIG_FILE).toBe('mcp-config.yml');
    });

    it('should have correct env var prefix', () => {
      expect(MCP_ENV_PREFIX).toBe('ACCRETE_');
    });

    it('should have correct env var mappings', () => {
      expect(MCP_ENV_VARS.LOG_LEVEL).toBe('ACCRETE_LOG_LEVEL');
      expect(MCP_ENV_VARS.MCP_CONFIG).toBe('ACCRETE_MCP_CONFIG');
    });
  });

  describe('LogLevel enum', () => {
    it('should accept valid log levels', () => {
      expect(LogLevel.parse('debug')).toBe('debug');
      expect(LogLevel.parse('info')).toBe('info');
      expect(LogLevel.parse('warn')).toBe('warn');
      expect(LogLevel.parse('error')).toBe('error');
    });

    it('should reject invalid log levels', () => {
      expect(() => LogLevel.parse('invalid')).toThrow();
      expect(() => LogLevel.parse('DEBUG')).toThrow(); // case sensitive
    });
  });

  describe('DecisionStatus enum', () => {
    it('should accept valid statuses', () => {
      expect(DecisionStatus.parse('proposed')).toBe('proposed');
      expect(DecisionStatus.parse('accepted')).toBe('accepted');
      expect(DecisionStatus.parse('deprecated')).toBe('deprecated');
      expect(DecisionStatus.parse('superseded')).toBe('superseded');
    });

    it('should reject invalid statuses', () => {
      expect(() => DecisionStatus.parse('invalid')).toThrow();
      expect(() => DecisionStatus.parse('ACCEPTED')).toThrow(); // case sensitive
    });
  });

  describe('McpConfigSchema', () => {
    it('should apply defaults for empty object', () => {
      const result = McpConfigSchema.parse({});
      expect(result.log_level).toBe('info');
      expect(result.max_decisions_in_context).toBe(20);
      expect(result.include_statuses).toEqual(['accepted']);
      expect(result.exclude_deprecated).toBe(true);
      expect(result.watch_enabled).toBe(true);
      expect(result.watch_debounce_ms).toBe(500);
    });

    it('should accept valid full config', () => {
      const config = {
        log_level: 'debug',
        max_decisions_in_context: 50,
        include_statuses: ['proposed', 'accepted'],
        exclude_deprecated: false,
        watch_enabled: false,
        watch_debounce_ms: 1000,
      };
      const result = McpConfigSchema.parse(config);
      expect(result).toEqual(config);
    });

    it('should reject invalid max_decisions_in_context', () => {
      expect(() => McpConfigSchema.parse({ max_decisions_in_context: 0 })).toThrow();
      expect(() => McpConfigSchema.parse({ max_decisions_in_context: 101 })).toThrow();
      expect(() => McpConfigSchema.parse({ max_decisions_in_context: -1 })).toThrow();
    });

    it('should reject invalid watch_debounce_ms', () => {
      expect(() => McpConfigSchema.parse({ watch_debounce_ms: 50 })).toThrow();
      expect(() => McpConfigSchema.parse({ watch_debounce_ms: 6000 })).toThrow();
    });

    it('should accept boundary values for max_decisions_in_context', () => {
      expect(McpConfigSchema.parse({ max_decisions_in_context: 1 }).max_decisions_in_context).toBe(1);
      expect(McpConfigSchema.parse({ max_decisions_in_context: 100 }).max_decisions_in_context).toBe(100);
    });

    it('should accept boundary values for watch_debounce_ms', () => {
      expect(McpConfigSchema.parse({ watch_debounce_ms: 100 }).watch_debounce_ms).toBe(100);
      expect(McpConfigSchema.parse({ watch_debounce_ms: 5000 }).watch_debounce_ms).toBe(5000);
    });
  });

  describe('McpConfigFileSchema', () => {
    it('should accept valid config file structure', () => {
      const fileContent = {
        mcp: {
          log_level: 'debug',
          max_decisions_in_context: 30,
        },
      };
      const result = McpConfigFileSchema.parse(fileContent);
      expect(result.mcp.log_level).toBe('debug');
      expect(result.mcp.max_decisions_in_context).toBe(30);
    });

    it('should accept empty mcp section', () => {
      const fileContent = { mcp: {} };
      const result = McpConfigFileSchema.parse(fileContent);
      expect(result.mcp).toEqual({});
    });

    it('should reject missing mcp key', () => {
      expect(() => McpConfigFileSchema.parse({})).toThrow();
    });
  });

  describe('parseConfig', () => {
    it('should parse valid config and apply defaults', () => {
      const raw = { log_level: 'debug' };
      const result = parseConfig(raw);
      expect(result.log_level).toBe('debug');
      expect(result.max_decisions_in_context).toBe(20); // default applied
    });

    it('should throw for invalid config', () => {
      const raw = { log_level: 'invalid' };
      expect(() => parseConfig(raw)).toThrow('Invalid MCP configuration');
    });

    it('should handle completely empty input', () => {
      const result = parseConfig({});
      expect(result).toEqual(DEFAULT_MCP_CONFIG);
    });
  });

  describe('mergeConfig', () => {
    it('should return defaults when no overrides', () => {
      const result = mergeConfig();
      expect(result).toEqual(DEFAULT_MCP_CONFIG);
    });

    it('should merge file config with defaults', () => {
      const fileConfig = { log_level: 'debug' as const };
      const result = mergeConfig(fileConfig);
      expect(result.log_level).toBe('debug');
      expect(result.max_decisions_in_context).toBe(20); // default preserved
    });

    it('should prioritize env overrides over file config', () => {
      const fileConfig = { log_level: 'debug' as const };
      const envOverrides = { log_level: 'error' as const };
      const result = mergeConfig(fileConfig, envOverrides);
      expect(result.log_level).toBe('error');
    });

    it('should merge partial configs correctly', () => {
      const fileConfig = { max_decisions_in_context: 50 };
      const envOverrides = { log_level: 'warn' as const };
      const result = mergeConfig(fileConfig, envOverrides);
      expect(result.max_decisions_in_context).toBe(50);
      expect(result.log_level).toBe('warn');
      expect(result.watch_enabled).toBe(true); // default preserved
    });
  });

  describe('type safety', () => {
    it('should be usable as McpConfig type', () => {
      const config: McpConfig = {
        log_level: 'info',
        max_decisions_in_context: 20,
        include_statuses: ['accepted'],
        exclude_deprecated: true,
        watch_enabled: true,
        watch_debounce_ms: 500,
      };
      expect(config).toBeDefined();
    });
  });
});
