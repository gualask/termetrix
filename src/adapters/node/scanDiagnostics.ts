import type { SizeScanner } from '../../modules/size/api';
import type { LoggerPort } from '../../shared/ports/loggerPort';

/** Observes the active scan without exposing Node process APIs to the application. */
export function observeScanMemory(scanner: SizeScanner, logger: LoggerPort): () => void {
	let before: NodeJS.MemoryUsage | undefined;
	return scanner.subscribe({
		onScanStart: () => {
			before = process.memoryUsage();
		},
		onScanEnd: () => {
			if (!before) return;
			const after = process.memoryUsage();
			const heap = (after.heapUsed - before.heapUsed) / 1024 / 1024;
			const external = (after.external - before.external) / 1024 / 1024;
			logger.info(
				`Scan memory: heap ${heap >= 0 ? '+' : ''}${heap.toFixed(1)} MB, external ${external >= 0 ? '+' : ''}${external.toFixed(1)} MB`,
			);
			before = undefined;
		},
	});
}
