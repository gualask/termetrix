import { ScanRoot } from '../../../shared/pathing/scanRoot';
import type { FsPort } from '../../../shared/ports/fsPort';
import { type LoggerPort, noopLogger } from '../../../shared/ports/loggerPort';
import { ScanRunner } from '../../../shared/runtime/scanRunner';
import type { ProgressData } from '../contracts/progress';
import type { ScanResult } from '../contracts/scan';
import type { SizeBreakdownResult } from '../contracts/sizeBreakdown';
import { computeSizeBreakdown } from '../domain/sizeBreakdown/computeSizeBreakdown';
import type { ExtendedScanResult } from '../domain/types';
import { ScanCache } from './cache/scanCache';
import { toPublicScanResult } from './cache/scanResultSanitizer';
import { scanProjectSize } from './engine/scanEngine';
import type { SizeScanConfig } from './engine/scanEngineTypes';

export interface SizeScanObserver {
	onScanStart?: (rootPath: string) => void;
	onProgress?: (progress: ProgressData) => void;
	onScanEnd?: () => void;
}

export interface SizeScannerOptions {
	fs: FsPort;
	getConfig: () => SizeScanConfig;
	logger?: LoggerPort;
}

/** Owns size execution, accepted results and their bounded cache. */
export class SizeScanner {
	private readonly runner = new ScanRunner<ExtendedScanResult>();
	private readonly cache = new ScanCache();
	private readonly observers = new Set<SizeScanObserver>();
	private readonly logger: LoggerPort;

	constructor(private readonly options: SizeScannerOptions) {
		this.logger = options.logger ?? noopLogger;
	}

	/** Returns an unsubscribe function; consumers own their subscription lifetime. */
	subscribe(observer: SizeScanObserver): () => void {
		this.observers.add(observer);
		return () => {
			this.observers.delete(observer);
		};
	}

	isScanInProgress(): boolean {
		return this.runner.isScanInProgress();
	}
	cancelCurrentScan(): void {
		this.runner.cancel();
	}

	getCachedResult(rootPath: string): ScanResult | undefined {
		return this.cache.get(rootPath);
	}

	getCachedBreakdown(rootPath: string): SizeBreakdownResult | undefined {
		const root = ScanRoot.fromPath(rootPath);
		if (!root) return undefined;
		const directoryMetrics = this.cache.getDirectoryMetrics(root.path);
		return directoryMetrics ? computeSizeBreakdown({ rootPath: root.path, directoryMetrics }) : undefined;
	}

	async scan(rootPath: string): Promise<ScanResult | undefined> {
		const root = ScanRoot.fromPath(rootPath);
		if (!root) return undefined;
		const result = await this.runner.run({
			onScanState: (running) =>
				this.notify((observer) => {
					if (running) observer.onScanStart?.(root.path);
					else observer.onScanEnd?.();
				}),
			task: (cancellationToken) =>
				scanProjectSize({
					rootPath: root.path,
					fs: this.options.fs,
					config: this.options.getConfig(),
					logger: this.logger,
					cancellationToken,
					onProgress: (progress) => {
						if (!cancellationToken.isCancellationRequested) {
							this.notify((observer) => observer.onProgress?.(progress));
						}
					},
				}),
			// Cache first: completion observers always read a coherent result and breakdown.
			onResult: (completed) => {
				if (completed.incompleteReason !== 'cancelled') this.cache.set(root.path, completed);
			},
		});
		return result ? toPublicScanResult(result) : undefined;
	}

	private notify(send: (observer: SizeScanObserver) => void): void {
		for (const observer of this.observers) {
			try {
				send(observer);
			} catch (error) {
				this.logger.error(`Scan observer error: ${String(error)}`);
			}
		}
	}
}
