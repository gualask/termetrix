import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { SIZE_SCAN_DEFAULTS, SizeScanner } from '../../src/modules/size/api';
import { deferred, fileFs } from '../support/scanFixtures';

const ROOT = path.resolve('workspace/project');
const config = () => ({ ...SIZE_SCAN_DEFAULTS });

test('size application: completion exposes a coherent cached result and breakdown', async () => {
	const scanner = new SizeScanner({ fs: fileFs(), getConfig: config });
	const observations: Array<{ running: boolean; bytes: number | undefined; root: string | undefined }> = [];
	scanner.subscribe({
		onScanEnd: () =>
			observations.push({
				running: scanner.isScanInProgress(),
				bytes: scanner.getCachedResult(ROOT)?.totalBytes,
				root: scanner.getCachedBreakdown(ROOT)?.rootPath,
			}),
	});
	const result = await scanner.scan(ROOT);
	assert.equal(result?.totalBytes, 42);
	assert.equal('directoryMetrics' in result!, false);
	assert.deepEqual(observations, [{ running: false, bytes: 42, root: ROOT }]);
});

test('size application: cancellation retains the last accepted result and its breakdown', async () => {
	let delayed = false;
	const entered = deferred<void>();
	const pending = deferred<{ size: number }>();
	const scanner = new SizeScanner({
		fs: fileFs({
			stat: async () => {
				if (!delayed) return { size: 42 };
				entered.resolve();
				return pending.promise;
			},
		}),
		getConfig: config,
	});
	const previous = await scanner.scan(ROOT);
	const breakdown = scanner.getCachedBreakdown(ROOT);
	delayed = true;
	const run = scanner.scan(ROOT);
	await entered.promise;
	scanner.cancelCurrentScan();
	pending.resolve({ size: 999 });
	assert.equal(await run, undefined);
	assert.deepEqual(scanner.getCachedResult(ROOT), previous);
	assert.deepEqual(scanner.getCachedBreakdown(ROOT), breakdown);
	assert.equal(scanner.isScanInProgress(), false);
});

test('size application: a slow superseded run cannot overwrite the newer result or emit completion', async () => {
	const entered = deferred<void>();
	const pending = deferred<{ size: number }>();
	let calls = 0;
	const scanner = new SizeScanner({
		fs: fileFs({
			stat: async () => {
				if (calls++ > 0) return { size: 84 };
				entered.resolve();
				return pending.promise;
			},
		}),
		getConfig: config,
	});
	let completions = 0;
	scanner.subscribe({
		onScanEnd: () => {
			completions++;
		},
	});
	const first = scanner.scan(ROOT);
	await entered.promise;
	const newest = await scanner.scan(ROOT);
	pending.resolve({ size: 999 });
	assert.equal(await first, undefined);
	assert.equal(newest?.totalBytes, 84);
	assert.deepEqual(scanner.getCachedResult(ROOT), newest);
	assert.equal(completions, 1);
});
