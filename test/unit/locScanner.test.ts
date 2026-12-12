import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { LOCScanner } from '../../src/modules/loc/api';
import { deferred, fileFs } from '../support/scanFixtures';

const ROOT = path.resolve('workspace/project');

test('LOC application: runs with an injected filesystem without the editor', async () => {
	const result = await new LOCScanner(fileFs()).scan(ROOT);
	assert.equal(result?.totalLines, 1);
	assert.deepEqual(result?.byLanguage, { TypeScript: 1 });
});

test('LOC application: a cancelled read is discarded and a subsequent scan succeeds', async () => {
	const entered = deferred<void>();
	const pending = deferred<string>();
	const fs = fileFs();
	let first = true;
	const scanner = new LOCScanner(
		fileFs({
			readFile: async (file, encoding) => {
				if (file.endsWith('.gitignore') || !first) return fs.readFile(file, encoding);
				first = false;
				entered.resolve();
				return pending.promise;
			},
		}),
	);
	const run = scanner.scan(ROOT);
	await entered.promise;
	scanner.cancelCurrentScan();
	pending.resolve('stale\nresult');
	assert.equal(await run, undefined);
	assert.equal((await scanner.scan(ROOT))?.totalLines, 1);
});
