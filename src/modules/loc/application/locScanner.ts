import type { FsPort } from '../../../shared/ports/fsPort';
import { ScanRunner } from '../../../shared/runtime/scanRunner';
import type { LOCResult } from '../contracts';
import { scanLOC } from './engine/locEngine';
import { LocPathFilter } from './filtering/locPathFilter';

/** LOC execution and cancellation, independent of the editor and panel lifetime. */
export class LOCScanner {
	private readonly pathFilter = new LocPathFilter();
	private readonly runner = new ScanRunner<LOCResult>();

	constructor(private readonly fs: FsPort) {}

	cancelCurrentScan(): void {
		this.runner.cancel();
	}

	async scan(rootPath: string): Promise<LOCResult | undefined> {
		return this.runner.run({
			task: (cancellationToken) => scanLOC({ rootPath, fs: this.fs, cancellationToken, pathFilter: this.pathFilter }),
		});
	}
}
