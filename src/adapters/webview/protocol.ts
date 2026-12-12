/**
 * Protocol types for Termetrix extension ↔ webview communication.
 *
 * This file is the single source of truth for:
 * - message envelopes (extension ↔ webview)
 * - transport-level DTOs (re-exported from shared contracts)
 * - small shared sentinels used by both sides (e.g. breakdown root segment)
 */

import type { LOCResult } from '../../modules/loc/contracts';
import type { ProgressData } from '../../modules/size/contracts/progress';
import type { ScanResult } from '../../modules/size/contracts/scan';
import type { SizeBreakdownResult } from '../../modules/size/contracts/sizeBreakdown';

export type { LOCResult } from '../../modules/loc/contracts';
export type { ProgressData } from '../../modules/size/contracts/progress';
export type { ScanResult } from '../../modules/size/contracts/scan';
export { isScanLimit } from '../../modules/size/contracts/scan';
export type {
	SizeBreakdownEntry,
	SizeBreakdownOthers,
	SizeBreakdownParent,
	SizeBreakdownResult,
} from '../../modules/size/contracts/sizeBreakdown';
export { SIZE_BREAKDOWN_ROOT_SEGMENT } from '../../modules/size/contracts/sizeBreakdown';

export interface ViewData {
	/** Whether a project root exists, independently of having scanned it. */
	hasRoot: boolean;
	isScanning: boolean;
	scanResult?: ScanResult;
	/** From the same scan as `scanResult`: present whenever that is. */
	breakdown?: SizeBreakdownResult;
}

export interface ErrorData {
	/** Error message to display */
	message: string;
}

export type MessageFromExtension =
	| { type: 'scanStart' }
	| { type: 'progress'; data: ProgressData }
	| { type: 'update'; data: ViewData }
	| { type: 'noRoot' }
	| { type: 'locScanStart' }
	| { type: 'locResult'; data: LOCResult }
	/** The LOC scan ended without a result (cancelled or failed). */
	| { type: 'locScanCancelled' }
	| { type: 'error'; data: ErrorData };

export type MessageToExtension =
	| { command: 'ready' }
	/**
	 * `path` can be absolute or root-relative; it is validated to stay within the current project root.
	 * Do not send display-only paths (e.g. breakdown `entry.path`).
	 */
	| { command: 'revealInExplorer'; path: string }
	/**
	 * `path` can be absolute or root-relative; it is validated to stay within the current project root.
	 * Do not send display-only paths (e.g. breakdown `entry.path`).
	 */
	| { command: 'openFile'; path: string }
	| { command: 'refresh' }
	| { command: 'cancelScan'; target: 'size' | 'loc' }
	| { command: 'calculateLOC' }
	/** Opens the setting of the limit that stopped the last size scan. */
	| { command: 'openScanLimitSetting' }
	| { command: 'reset' };
