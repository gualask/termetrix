import type { DurationMs, PositiveInt } from '../../../../shared/numericValueObjects';
import type { FsPort } from '../../../../shared/ports/fsPort';
import type { LoggerPort } from '../../../../shared/ports/loggerPort';
import type { CancellationToken } from '../../../../shared/runtime/cancellationToken';
import type { ProgressData } from '../../contracts/progress';
import type { ScanCompletion } from '../../domain/scanCompletion';

/**
 * Mutable scan counters used on the hot path.
 * Kept as primitives for performance; invariants are enforced by the mutating code.
 */
export interface ScanRuntimeState {
	totalBytes: number;
	directoriesScanned: number;
	skippedCount: number;
	completion: ScanCompletion;
	stopScheduling: boolean;
}

export interface SizeScanConfig {
	maxDurationSeconds: number;
	maxDirectories: number;
	fsConcurrency: number;
}

/**
 * Normalized scan limits used by stop conditions.
 * Branded numeric types keep units and validation explicit (ms, positive counts).
 */
export interface SizeScanBudget {
	startTimeMs: number;
	maxDurationMs: DurationMs;
	maxDirectories: PositiveInt;
	cancellationToken: CancellationToken;
}

export interface SizeScanParams {
	rootPath: string;
	config: SizeScanConfig;
	fs: FsPort;
	cancellationToken: CancellationToken;
	onProgress?: (progress: ProgressData) => void;
	logger?: LoggerPort;
}
