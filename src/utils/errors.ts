/**
 * T014: Error formatting utilities with chalk styling
 *
 * Provides consistent CLI output formatting for:
 * - Success messages (green checkmark)
 * - Error messages (red X)
 * - Warning messages (yellow)
 * - Info messages (cyan)
 */

import chalk from 'chalk';

/**
 * Format a success message with green checkmark
 */
export function success(message: string): string {
  return chalk.green('✓') + ' ' + message;
}

/**
 * Format an error message with red X
 */
export function error(message: string): string {
  return chalk.red('✗') + ' ' + message;
}

/**
 * Format a warning message in yellow
 */
export function warning(message: string): string {
  return chalk.yellow('⚠') + ' ' + message;
}

/**
 * Format an info message in cyan
 */
export function info(message: string): string {
  return chalk.cyan('ℹ') + ' ' + message;
}

/**
 * Format a file path with underline for emphasis
 */
export function filepath(path: string): string {
  return chalk.underline(path);
}

/**
 * Format bold text for emphasis
 */
export function bold(text: string): string {
  return chalk.bold(text);
}

/**
 * Print a success message to stdout
 */
export function logSuccess(message: string): void {
  console.log(success(message));
}

/**
 * Print an error message to stderr
 */
export function logError(message: string): void {
  console.error(error(message));
}

/**
 * Print a warning message to stderr
 */
export function logWarning(message: string): void {
  console.error(warning(message));
}

/**
 * Print an info message to stdout
 */
export function logInfo(message: string): void {
  console.log(info(message));
}

/**
 * Format a CLI error with suggestion
 * Follows pattern: ✗ [Error description]\n\n[Suggested resolution]
 */
export function formatError(description: string, suggestion?: string): string {
  let output = error(description);
  if (suggestion) {
    output += '\n\n' + suggestion;
  }
  return output;
}

/**
 * Format a not-initialized error
 */
export function notInitializedError(): string {
  return formatError(
    'Accrete is not initialized in this directory.',
    "Run 'accrete init' first."
  );
}

/**
 * Format an invalid decision type error
 */
export function invalidTypeError(invalidType: string): string {
  return formatError(
    `Invalid decision type: ${invalidType}`,
    'Valid types: adr, pdr, sdr'
  );
}

/**
 * Format benchmark-specific errors with optional context key/values.
 */
export function benchmarkError(
  message: string,
  context?: Record<string, string | number | boolean | undefined>,
): string {
  if (!context) {
    return formatError(message);
  }

  const entries = Object.entries(context)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${String(value)}`);

  if (entries.length === 0) {
    return formatError(message);
  }

  return formatError(message, `Context: ${entries.join(', ')}`);
}

/**
 * Log benchmark errors with compact contextual diagnostics.
 */
export function logBenchmarkError(
  message: string,
  context?: Record<string, string | number | boolean | undefined>,
): void {
  console.error(benchmarkError(message, context));
}
