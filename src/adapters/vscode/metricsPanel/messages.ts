import type {
	ErrorData,
	LOCResult,
	MessageFromExtension,
	ProgressData,
	ScanResult,
	SizeBreakdownResult,
} from '../types';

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

/**
 * Creates a recoverable `error` message to display in the panel.
 * @param data - Error payload including message, code, and recoverability flag.
 */
export function createErrorMessage(data: ErrorData): MessageFromExtension {
	return { type: 'error', data };
}

/** Creates a `noRoot` message indicating no workspace root is currently available. */
export function createNoRootMessage(): MessageFromExtension {
	return { type: 'noRoot' };
}

/** Wraps an application result in the webview transport envelope. */
export function createBreakdownMessage(breakdown: SizeBreakdownResult): MessageFromExtension {
	return { type: 'deepScanResult', data: breakdown };
}

/**
 * Creates an `update` message reflecting the latest scan result and scanning state.
 * @param params.hasRoot - Whether a project root is available.
 * @param params.scanResult - Most recent scan result (may be undefined before any scan).
 * @param params.isScanning - Whether a scan is currently in progress.
 */
export function createUpdateMessage(params: {
	hasRoot: boolean;
	scanResult: ScanResult | undefined;
	isScanning: boolean;
}): MessageFromExtension {
	return {
		type: 'update',
		data: {
			hasRoot: params.hasRoot,
			scanResult: params.scanResult,
			isScanning: params.isScanning,
		},
	};
}
