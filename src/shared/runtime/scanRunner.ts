import type { CancellationToken } from './cancellationToken';

/** Owns one active execution. Superseded tasks may finish, but cannot publish results. */
export class ScanRunner<T> {
	private current: { isCancellationRequested: boolean } | undefined;

	isScanInProgress(): boolean {
		return this.current !== undefined;
	}

	cancel(): void {
		if (this.current) this.current.isCancellationRequested = true;
	}

	async run(params: {
		task: (token: CancellationToken) => Promise<T>;
		onResult?: (result: T) => void;
		onScanState?: (isRunning: boolean) => void;
	}): Promise<T | undefined> {
		this.cancel();
		const token = { isCancellationRequested: false };
		this.current = token;
		try {
			params.onScanState?.(true);
			const result = await params.task(token);
			if (this.current !== token || token.isCancellationRequested) return undefined;
			params.onResult?.(result);
			return result;
		} catch (error) {
			if (this.current !== token || token.isCancellationRequested) return undefined;
			throw error;
		} finally {
			if (this.current === token) {
				this.current = undefined;
				params.onScanState?.(false);
			}
		}
	}
}
