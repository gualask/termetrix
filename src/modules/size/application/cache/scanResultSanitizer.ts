import type { ScanResult } from '../../contracts/scan';
import type { ExtendedScanResult } from '../../domain/types';

/**
 * Converts an internal scan result to a transport-safe/result-safe shape.
 * Removes extension-host-only fields.
 */
export function toPublicScanResult(result: ExtendedScanResult): ScanResult {
	const { directoryMetrics: _directoryMetrics, ...slimResult } = result;
	return slimResult;
}
