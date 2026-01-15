/**
 * T055-T056: Integration tests for MCP server
 *
 * Tests:
 * - T055: MCP server startup/shutdown lifecycle
 * - T056: Tool invocations via MCP server
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  AccreteMcpServer,
  createMcpServer,
  type ServerStatus,
} from '../../src/services/mcp/mcp-server.js';
import { DEFAULT_MCP_CONFIG } from '../../src/models/mcp-config.js';

// Mock stdio transport to avoid actual I/O
vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: class MockStdioTransport {
    close = vi.fn().mockResolvedValue(undefined);
  },
}));

// Mock MCP Server to capture registrations
const mockToolRegistrations: Map<string, unknown> = new Map();
const mockResourceRegistrations: Map<string, unknown> = new Map();

vi.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: class MockMcpServer {
    tool(name: string, description: string, schema: unknown, handler: unknown) {
      mockToolRegistrations.set(name, { description, schema, handler });
    }
    resource(name: string, uri: unknown, ...rest: unknown[]) {
      mockResourceRegistrations.set(name, { uri, rest });
    }
    connect = vi.fn().mockResolvedValue(undefined);
  },
  ResourceTemplate: class MockResourceTemplate {
    constructor(public pattern: string, public options?: unknown) {}
  },
}));

// Mock index service to avoid DB initialization
vi.mock('../../src/services/index/index-service.js', () => ({
  IndexService: class MockIndexService {
    initialize = vi.fn().mockResolvedValue({ success: true });
    close = vi.fn().mockResolvedValue(undefined);
    getKuzuService = vi.fn().mockReturnValue({
      getAllDecisions: vi.fn().mockResolvedValue([]),
      getDecision: vi.fn().mockResolvedValue(null),
    });
  },
}));

// Mock search service
vi.mock('../../src/services/search/search-service.js', () => ({
  SearchService: class MockSearchService {
    searchWithRelationships = vi.fn().mockResolvedValue([]);
  },
}));

// Mock document processor
vi.mock('../../src/services/index/document-processor.js', () => ({
  DocumentProcessor: class MockDocumentProcessor {
    discover = vi.fn().mockResolvedValue([]);
    parse = vi.fn().mockResolvedValue(null);
  },
}));

// Mock file watcher
vi.mock('../../src/services/mcp/file-watcher.js', () => ({
  createFileWatcher: vi.fn().mockReturnValue({
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    on: vi.fn(),
    getStatus: vi.fn().mockReturnValue('active'),
  }),
  FileWatcherService: class MockFileWatcher {
    start = vi.fn().mockResolvedValue(undefined);
    stop = vi.fn().mockResolvedValue(undefined);
    on = vi.fn();
    getStatus = vi.fn().mockReturnValue('active');
  },
}));

// Mock logger
vi.mock('../../src/utils/logger.js', () => ({
  mcpLogger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  setLogLevel: vi.fn(),
}));

// Mock chokidar
vi.mock('chokidar', () => ({
  default: {
    watch: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      close: vi.fn().mockResolvedValue(undefined),
    }),
  },
}));

describe('MCP Server Integration', () => {
  let server: AccreteMcpServer;

  beforeEach(() => {
    mockToolRegistrations.clear();
    mockResourceRegistrations.clear();
    vi.clearAllMocks();
    server = createMcpServer('/test/project');
  });

  afterEach(async () => {
    if (server.getState().status === 'running') {
      await server.stop();
    }
  });

  describe('T055: Server Lifecycle', () => {
    describe('createMcpServer factory', () => {
      it('should create server instance', () => {
        const instance = createMcpServer();
        expect(instance).toBeInstanceOf(AccreteMcpServer);
      });

      it('should accept custom basePath', () => {
        const instance = createMcpServer('/custom/path');
        expect(instance).toBeInstanceOf(AccreteMcpServer);
      });
    });

    describe('initial state', () => {
      it('should start with stopped status', () => {
        expect(server.getState().status).toBe('stopped');
      });

      it('should have default config initially', () => {
        const state = server.getState();
        expect(state.config).toEqual(DEFAULT_MCP_CONFIG);
      });

      it('should have zero decisions loaded initially', () => {
        expect(server.getState().decisionsLoaded).toBe(0);
      });
    });

    describe('start', () => {
      it('should transition to running status', async () => {
        await server.start({ watch: false });
        expect(server.getState().status).toBe('running');
      });

      it('should set start time', async () => {
        await server.start({ watch: false });
        expect(server.getState().startTime).toBeInstanceOf(Date);
      });

      it('should not start again if already running', async () => {
        await server.start({ watch: false });
        const firstStartTime = server.getState().startTime;

        await server.start({ watch: false });
        // Should still be running but not throw
        expect(server.getState().status).toBe('running');
        expect(server.getState().startTime).toEqual(firstStartTime);
      });
    });

    describe('stop', () => {
      it('should transition to stopped status', async () => {
        await server.start({ watch: false });
        await server.stop();
        expect(server.getState().status).toBe('stopped');
      });

      it('should handle stop when not started', async () => {
        await expect(server.stop()).resolves.not.toThrow();
      });

      it('should handle multiple stop calls', async () => {
        await server.start({ watch: false });
        await server.stop();
        await expect(server.stop()).resolves.not.toThrow();
      });
    });

    describe('shutdown handlers', () => {
      it('should register shutdown handler', () => {
        const handler = vi.fn().mockResolvedValue(undefined);
        server.onShutdown(handler);
        // Handler registered, will be called during stop
        expect(() => server.onShutdown(handler)).not.toThrow();
      });

      it('should call shutdown handlers on stop', async () => {
        const handler = vi.fn().mockResolvedValue(undefined);
        server.onShutdown(handler);
        await server.start({ watch: false });
        await server.stop();
        expect(handler).toHaveBeenCalled();
      });
    });

    describe('config loading', () => {
      it('should load config on start', async () => {
        await server.start({ watch: false });
        const state = server.getState();
        expect(state.config).toBeDefined();
      });

      it('should use default config when no file exists', async () => {
        await server.start({ watch: false });
        const state = server.getState();
        expect(state.config.log_level).toBe('info');
        expect(state.config.max_decisions_in_context).toBe(20);
      });
    });
  });

  describe('T056: Tool and Resource Registration', () => {
    describe('tool registration', () => {
      it('should register accrete_query tool', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.has('accrete_query')).toBe(true);
      });

      it('should register accrete_list_decisions tool', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.has('accrete_list_decisions')).toBe(true);
      });

      it('should register accrete_get_decision tool', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.has('accrete_get_decision')).toBe(true);
      });

      it('should register accrete_context tool', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.has('accrete_context')).toBe(true);
      });

      it('should register accrete_create_decision tool', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.has('accrete_create_decision')).toBe(true);
      });

      it('should register all 5 tools', async () => {
        await server.start({ watch: false });
        expect(mockToolRegistrations.size).toBe(5);
      });
    });

    describe('resource registration', () => {
      it('should register decisions-list resource', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.has('decisions-list')).toBe(true);
      });

      it('should register decisions-by-type resource', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.has('decisions-by-type')).toBe(true);
      });

      it('should register decision-content resource', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.has('decision-content')).toBe(true);
      });

      it('should register decisions-by-tag resource', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.has('decisions-by-tag')).toBe(true);
      });

      it('should register config resource', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.has('config')).toBe(true);
      });

      it('should register all 5 resources', async () => {
        await server.start({ watch: false });
        expect(mockResourceRegistrations.size).toBe(5);
      });
    });

    describe('provider access', () => {
      it('should expose resource provider after start', async () => {
        await server.start({ watch: false });
        expect(server.getResourceProvider()).toBeDefined();
      });

      it('should return null resource provider before start', () => {
        expect(server.getResourceProvider()).toBeNull();
      });

      it('should expose MCP server instance', () => {
        expect(server.getMcpServer()).toBeDefined();
      });
    });
  });

  describe('File Watcher Integration', () => {
    it('should create file watcher when enabled', async () => {
      await server.start({ watch: true });
      expect(server.getFileWatcher()).toBeDefined();
    });

    it('should not create file watcher when disabled', async () => {
      await server.start({ watch: false });
      expect(server.getFileWatcher()).toBeNull();
    });
  });
});

describe('MCP Server State Transitions', () => {
  let server: AccreteMcpServer;

  beforeEach(() => {
    mockToolRegistrations.clear();
    mockResourceRegistrations.clear();
    vi.clearAllMocks();
    server = createMcpServer();
  });

  afterEach(async () => {
    try {
      await server.stop();
    } catch {
      // Ignore errors on cleanup
    }
  });

  it('should follow stopped -> starting -> running -> stopping -> stopped', async () => {
    const states: ServerStatus[] = [];

    // Initial state
    states.push(server.getState().status);
    expect(states[0]).toBe('stopped');

    // Start
    await server.start({ watch: false });
    states.push(server.getState().status);
    expect(states[1]).toBe('running');

    // Stop
    await server.stop();
    states.push(server.getState().status);
    expect(states[2]).toBe('stopped');
  });
});
