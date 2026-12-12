/**
 * Shared formatting utilities for Termetrix.
 *
 * These formatters are used by both the extension and the webview UI.
 */

import {
	isScanLimit,
	SCAN_LIMIT_OPTIONS,
	type ScanIncompleteReason,
	type ScanLimit,
} from '../../modules/size/contracts/scan';

/**
 * Format bytes to human-readable string.
 * @param bytes Number of bytes.
 * @returns Formatted string (e.g., "18.2 GB").
 *
 * NOTE: Uses a readability-oriented unit switch threshold (1000) and promotes values like
 * "1000.0 MB" to "1.0 GB" to avoid awkward 4-digit outputs in intermediate units.
 */
export function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes === 0) {
		return '0 B';
	}

	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const k = 1024;
	const unitSwitchThreshold = 1000;

	let unitIndex = 0;
	let value = Math.abs(bytes);

	while (unitIndex < units.length - 1) {
		const threshold = unitIndex === 0 ? k : unitSwitchThreshold;
		if (value < threshold) break;
		value /= k;
		unitIndex++;
	}

	const sign = bytes < 0 ? '-' : '';
	const decimals = unitIndex === 0 ? 0 : 1;
	let rounded = Number(value.toFixed(decimals));

	// Avoid edge-case "1000.0 MB" (or similar) caused by rounding near the unit boundary.
	if (unitIndex > 0 && rounded >= unitSwitchThreshold && unitIndex < units.length - 1) {
		unitIndex++;
		value /= k;
		rounded = Number(value.toFixed(1));
	}

	return `${sign}${rounded.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

const countFormat = new Intl.NumberFormat('en-US');

/**
 * Formats an integer count with thousands separators.
 * The locale is fixed to match the English labels and the decimal point of `formatBytes`:
 * the system locale can produce "98.013 files · avg 50.1 KB".
 * @param value - Count to format.
 */
export function formatCount(value: number): string {
	return countFormat.format(value);
}

const SCAN_LIMIT_LABELS: Record<ScanLimit, string> = {
	time_limit: 'scan timed out',
	dir_limit: 'folder limit reached',
};

/**
 * Explains why a scan is incomplete and, when a limit stopped it, which setting to raise.
 * @param reason - The incomplete reason code, or undefined.
 * @returns A human-readable description of why the scan was incomplete.
 */
export function formatIncompleteReason(reason: ScanIncompleteReason | undefined): string {
	if (!isScanLimit(reason)) return 'scan did not complete';
	return `${SCAN_LIMIT_LABELS[reason]} — increase ${SCAN_LIMIT_OPTIONS[reason]} in settings for a full scan`;
}
