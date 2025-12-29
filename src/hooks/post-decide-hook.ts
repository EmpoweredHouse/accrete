/**
 * T033-T035: Post-decide hook for automatic indexing
 *
 * Automatically indexes decision records after creation/modification.
 * Handles errors gracefully - logs warnings but doesn't fail the main command.
 */

import { IndexService } from '../services/index/index-service.js';

/**
 * Options for the post-decide hook
 */
export interface PostDecideHookOptions {
  /** Path to the decision file that was created/modified */
  path: string;

  /** Whether to log verbose output */
  verbose?: boolean;

  /** Custom root directory (defaults to cwd) */
  rootDir?: string;
}

/**
 * Result of the hook execution
 */
export interface PostDecideHookResult {
  /** Whether indexing succeeded */
  success: boolean;

  /** The action taken */
  action: 'indexed' | 'updated' | 'skipped' | 'failed';

  /** Error message if failed */
  error?: string;

  /** Duration in milliseconds */
  duration: number;
}

/**
 * T033: Execute post-decide hook to index a decision record
 *
 * This hook should be called after a decision record is created or modified
 * via the `accrete decide` command.
 *
 * @param options - Hook options
 * @returns Hook result
 */
export async function executePostDecideHook(
  options: PostDecideHookOptions,
): Promise<PostDecideHookResult> {
  const startTime = Date.now();
  const rootDir = options.rootDir || process.cwd();

  try {
    const indexService = new IndexService(rootDir);

    // Check if index is initialized
    const status = await indexService.status();

    if (!status.initialized) {
      // T035: Index not initialized - skip silently
      if (options.verbose) {
        console.log('Semantic index not initialized, skipping auto-indexing.');
      }
      return {
        success: true,
        action: 'skipped',
        duration: Date.now() - startTime,
      };
    }

    // Index the document
    const result = await indexService.indexDocument(options.path);

    if (options.verbose) {
      if (result.action === 'created') {
        console.log(`Indexed new decision: ${result.id}`);
      } else if (result.action === 'updated') {
        console.log(`Updated index for: ${result.id}`);
      } else {
        console.log(`Decision already indexed: ${result.id}`);
      }
    }

    return {
      success: result.success,
      action: result.action === 'created' ? 'indexed' : result.action,
      duration: Date.now() - startTime,
    };
  } catch (error) {
    // T035: Handle errors gracefully - log warning but don't fail
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';

    if (options.verbose) {
      console.warn(`Warning: Failed to index decision: ${errorMessage}`);
    }

    return {
      success: false,
      action: 'failed',
      error: errorMessage,
      duration: Date.now() - startTime,
    };
  }
}

/**
 * T034: Helper to integrate hook with decide command
 *
 * Usage in decide command:
 * ```typescript
 * import { integratePostDecideHook } from '../hooks/post-decide-hook.js';
 *
 * // After creating decision
 * await integratePostDecideHook(decisionPath, { verbose: options.verbose });
 * ```
 */
export async function integratePostDecideHook(
  decisionPath: string,
  options?: { verbose?: boolean; rootDir?: string },
): Promise<void> {
  // Fire and forget - don't await if non-blocking is preferred
  const result = await executePostDecideHook({
    path: decisionPath,
    verbose: options?.verbose,
    rootDir: options?.rootDir,
  });

  // Only log errors if verbose
  if (!result.success && result.error && options?.verbose) {
    console.warn(`Auto-indexing warning: ${result.error}`);
  }
}

/**
 * Async fire-and-forget version that doesn't block
 */
export function triggerPostDecideHookAsync(
  decisionPath: string,
  options?: { verbose?: boolean; rootDir?: string },
): void {
  executePostDecideHook({
    path: decisionPath,
    verbose: options?.verbose,
    rootDir: options?.rootDir,
  }).catch((error) => {
    if (options?.verbose) {
      console.warn(`Auto-indexing error: ${error}`);
    }
  });
}
