/**
 * T005: MCP-compatible logging utility
 *
 * All MCP server logging MUST go to stderr because stdout is reserved
 * for the MCP protocol communication via stdio transport.
 *
 * Features:
 * - Structured log format with timestamps
 * - Configurable log levels
 * - JSON output for machine parsing
 * - Color support for human-readable stderr
 */

import chalk from 'chalk';
import type { LogLevel } from '../models/mcp-config.js';

/**
 * Log level priority (lower number = higher priority)
 */
const LOG_PRIORITY: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

/**
 * Log level colors for human-readable output
 */
const LOG_COLORS: Record<LogLevel, (text: string) => string> = {
  error: chalk.red,
  warn: chalk.yellow,
  info: chalk.cyan,
  debug: chalk.gray,
};

/**
 * Log level prefixes
 */
const LOG_PREFIX: Record<LogLevel, string> = {
  error: 'ERROR',
  warn: 'WARN',
  info: 'INFO',
  debug: 'DEBUG',
};

/**
 * Logger configuration
 */
interface LoggerConfig {
  level: LogLevel;
  json: boolean;
  timestamps: boolean;
  colors: boolean;
}

/**
 * Default logger configuration
 */
const DEFAULT_CONFIG: LoggerConfig = {
  level: 'info',
  json: false,
  timestamps: true,
  colors: true,
};

/**
 * Current logger configuration
 */
let currentConfig: LoggerConfig = { ...DEFAULT_CONFIG };

/**
 * Configure the logger
 */
export function configureLogger(config: Partial<LoggerConfig>): void {
  currentConfig = { ...currentConfig, ...config };
}

/**
 * Get current log level
 */
export function getLogLevel(): LogLevel {
  return currentConfig.level;
}

/**
 * Set log level
 */
export function setLogLevel(level: LogLevel): void {
  currentConfig.level = level;
}

/**
 * Check if a log level should be output based on current configuration
 */
function shouldLog(level: LogLevel): boolean {
  return LOG_PRIORITY[level] <= LOG_PRIORITY[currentConfig.level];
}

/**
 * Format timestamp for log output
 */
function formatTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Log a message to stderr
 * @param level - Log level
 * @param message - Main message
 * @param data - Optional structured data
 */
export function log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
  if (!shouldLog(level)) {
    return;
  }

  if (currentConfig.json) {
    // JSON output for machine parsing
    const logObject = {
      timestamp: formatTimestamp(),
      level,
      message,
      ...(data && { data }),
    };
    console.error(JSON.stringify(logObject));
  } else {
    // Human-readable output
    const parts: string[] = [];

    if (currentConfig.timestamps) {
      parts.push(chalk.gray(`[${formatTimestamp()}]`));
    }

    const prefix = currentConfig.colors
      ? LOG_COLORS[level](`[${LOG_PREFIX[level]}]`)
      : `[${LOG_PREFIX[level]}]`;
    parts.push(prefix);

    parts.push(message);

    if (data) {
      parts.push(chalk.gray(JSON.stringify(data)));
    }

    console.error(parts.join(' '));
  }
}

/**
 * Log a debug message
 */
export function debug(message: string, data?: Record<string, unknown>): void {
  log('debug', message, data);
}

/**
 * Log an info message
 */
export function info(message: string, data?: Record<string, unknown>): void {
  log('info', message, data);
}

/**
 * Log a warning message
 */
export function warn(message: string, data?: Record<string, unknown>): void {
  log('warn', message, data);
}

/**
 * Log an error message
 */
export function error(message: string, data?: Record<string, unknown>): void {
  log('error', message, data);
}

/**
 * Create a child logger with a prefix
 * Useful for component-specific logging
 */
export function createLogger(prefix: string): {
  debug: (message: string, data?: Record<string, unknown>) => void;
  info: (message: string, data?: Record<string, unknown>) => void;
  warn: (message: string, data?: Record<string, unknown>) => void;
  error: (message: string, data?: Record<string, unknown>) => void;
} {
  const prefixMessage = (msg: string) => `[${prefix}] ${msg}`;

  return {
    debug: (message, data) => debug(prefixMessage(message), data),
    info: (message, data) => info(prefixMessage(message), data),
    warn: (message, data) => warn(prefixMessage(message), data),
    error: (message, data) => error(prefixMessage(message), data),
  };
}

/**
 * MCP server-specific logger
 * Pre-configured with 'MCP' prefix
 */
export const mcpLogger = createLogger('MCP');
