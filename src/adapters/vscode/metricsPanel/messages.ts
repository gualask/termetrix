import type { ProjectSizeScanner } from '../sizeScan/projectSizeScanner';
import type { ErrorData, LOCResult, MessageFromExtension, ProgressData } from '../types';

/** Creates a `scanStart` message signalling that a size scan has begun. */
export function createScanStartMessage(): MessageFromExtension {
	return { type: 'scanStart' };
}

/**
 * Creates a `progress` message with current scan progress data.
 * @param progress - Bytes and directories scanned so far.
 */
export function createProgressMessage(progress: ProgressData): MessageFromExtension {
	return { type: 'progress', data: progress };
}

/** Creates a `locScanStart` message signalling that a LOC scan has begun. */
export function createLocScanStartMessage(): MessageFromExtension {
	return { type: 'locScanStart' };
}

/**
 * Creates a `locResult` message carrying the completed LOC scan result.
 * @param result - Final LOC scan result.
 */
export function createLocResultMessage(result: LOCResult): MessageFromExtension {
	return { type: 'locResult', data: result };
}

/** Creates a `locScanCancelled` message signalling that the LOC scan ended without a result. */
export function createLocScanCancelledMessage(): MessageFromExtension {
	return { type: 'locScanCancelled' };
}

/** Creates an `error` message to display in the panel. */
export function createErrorMessage(data: ErrorData): MessageFromExtension {
	return { type: 'error', data };
}

/** Creates a `noRoot` message indicating no workspace root is currently available. */
export function createNoRootMessage(): MessageFromExtension {
	return { type: 'noRoot' };
}

/**
 * Creates an `update` message with everything the panel shows about Size.
 * One message for total and breakdown: the panel never shows one scan's total with another's folders.
 * @param scanner - Source of the current root and its cached scan.
 */
export function createSizeUpdateMessage(
	scanner: Pick<ProjectSizeScanner, 'getCurrentRoot' | 'getCachedResult' | 'getCachedBreakdown' | 'isScanInProgress'>,
): MessageFromExtension {
	const root = scanner.getCurrentRoot();
	return {
		type: 'update',
		data: {
			hasRoot: Boolean(root),
			isScanning: scanner.isScanInProgress(),
			scanResult: root ? scanner.getCachedResult(root) : undefined,
			breakdown: root ? scanner.getCachedBreakdown(root) : undefined,
		},
	};
}
