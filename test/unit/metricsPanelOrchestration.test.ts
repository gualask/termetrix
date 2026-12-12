import assert from 'node:assert/strict';
import test from 'node:test';
import * as vscode from 'vscode';
import { startLocScanForPanel } from '../../src/adapters/vscode/metricsPanel/commands/handlers/loc';
import { createSettingsHandlers } from '../../src/adapters/vscode/metricsPanel/commands/handlers/settings';
import { startSizeScanForPanel } from '../../src/adapters/vscode/metricsPanel/commands/handlers/size';
import type { MetricsPanelCommandDeps } from '../../src/adapters/vscode/metricsPanel/commands/types';
import { MetricsPanelSessionState } from '../../src/adapters/vscode/metricsPanel/state/metricsPanelSessionState';
import type { LOCResult, MessageFromExtension, ScanResult } from '../../src/adapters/vscode/types';
import { deferred } from '../support/scanFixtures';

const ROOT_A = '/workspace/project-a';
const ROOT_B = '/workspace/project-b';
const result: LOCResult = {
	totalLines: 42,
	byLanguage: { TypeScript: 42 },
	topFiles: [],
	scannedFiles: 1,
	skippedFiles: 0,
};

function harness(
	options: {
		cachedResult?: ScanResult;
		sizeScan?: (root: string) => Promise<ScanResult | undefined>;
		locScan?: (root: string) => Promise<LOCResult | undefined>;
	} = {},
) {
	let root: string | undefined = ROOT_A;
	let open = true;
	const messages: MessageFromExtension[] = [];
	const sizeRoots: string[] = [];
	const locRoots: string[] = [];
	const sessionState = new MetricsPanelSessionState();
	const deps: MetricsPanelCommandDeps = {
		scanner: {
			getCurrentRoot: () => root,
			getCachedResult: () => options.cachedResult,
			getCachedBreakdown: () => undefined,
			isScanInProgress: () => false,
			scan: async (path) => {
				sizeRoots.push(path!);
				return options.sizeScan?.(path!);
			},
			cancelCurrentScan: () => undefined,
		},
		locScanner: {
			scan: async (path) => {
				locRoots.push(path);
				return options.locScan?.(path);
			},
			cancelCurrentScan: () => undefined,
		},
		sessionState,
		isPanelOpen: () => open,
		getPreferredEditorColumn: () => undefined,
		sendMessage: (message) => messages.push(message),
	};
	return {
		deps,
		messages,
		sizeRoots,
		locRoots,
		setRoot: (path: string) => {
			root = path;
			sessionState.syncPanelRootPath(path);
		},
		close: () => {
			open = false;
			sessionState.clearInternals();
		},
		reopen: () => {
			open = true;
		},
	};
}

test('panel requests: LOC completion is discarded after a root change', async () => {
	const scan = deferred<LOCResult | undefined>();
	const h = harness({ locScan: () => scan.promise });
	const run = startLocScanForPanel(h.deps);
	h.setRoot(ROOT_B);
	scan.resolve(result);
	await run;
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart'],
	);
});

test('panel requests: LOC completion is discarded after closing the panel', async () => {
	const scan = deferred<LOCResult | undefined>();
	const h = harness({ locScan: () => scan.promise });
	const run = startLocScanForPanel(h.deps);
	h.close();
	scan.resolve(result);
	await run;
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart'],
	);
});

test('panel requests: a previous panel cannot publish into a reopened panel or finish its request', async () => {
	const old = deferred<LOCResult | undefined>();
	const current = deferred<LOCResult | undefined>();
	let calls = 0;
	const h = harness({ locScan: () => (calls++ === 0 ? old.promise : current.promise) });
	const first = startLocScanForPanel(h.deps);
	h.close();
	h.reopen();
	const second = startLocScanForPanel(h.deps);
	old.resolve(result);
	await first;
	await startLocScanForPanel(h.deps);
	assert.equal(h.locRoots.length, 2);
	current.resolve(result);
	await second;
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart', 'locScanStart', 'locResult'],
	);
});

test('panel requests: cancellation allows recalculation and duplicate size refreshes coalesce', async () => {
	const size = deferred<ScanResult | undefined>();
	const h = harness({ sizeScan: () => size.promise, locScan: async () => undefined });
	await startLocScanForPanel(h.deps);
	await startLocScanForPanel(h.deps);
	assert.equal(h.locRoots.length, 2);
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart', 'locScanCancelled', 'locScanStart', 'locScanCancelled'],
	);
	const first = startSizeScanForPanel(h.deps);
	await startSizeScanForPanel(h.deps);
	assert.deepEqual(h.sizeRoots, [ROOT_A]);
	size.resolve(undefined);
	await first;
	// Size results are published by the completion observer, not by command callbacks.
	assert.equal(h.messages.filter((m) => m.type === 'update').length, 0);
});

test('panel requests: errors from an obsolete root cannot overwrite the current panel', async () => {
	const scan = deferred<LOCResult | undefined>();
	const h = harness({ locScan: () => scan.promise });
	const run = startLocScanForPanel(h.deps);
	h.setRoot(ROOT_B);
	scan.reject(new Error('old root failed'));
	await run;
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart'],
	);
});

test('panel requests: a failed LOC scan reports the error and ends the calculation', async () => {
	const h = harness({ locScan: () => Promise.reject(new Error('unreadable')) });
	await startLocScanForPanel(h.deps);
	assert.deepEqual(
		h.messages.map((m) => m.type),
		['locScanStart', 'error', 'locScanCancelled'],
	);
});

for (const [incompleteReason, expected] of [
	['time_limit', ['workbench.action.openSettings', '@id:termetrix.scan.maxDurationSeconds']],
	['dir_limit', ['workbench.action.openSettings', '@id:termetrix.scan.maxDirectories']],
	['cancelled', undefined],
] as const) {
	test(`panel settings: an incomplete scan (${incompleteReason}) opens only the limit that stopped it`, async (t) => {
		let executed: unknown[] | undefined;
		t.mock.method(vscode.commands, 'executeCommand', async (...args: unknown[]) => {
			executed = args;
		});
		const h = harness({
			cachedResult: {
				rootPath: ROOT_A,
				totalBytes: 1,
				metadata: { startTime: 0, endTime: 1, duration: 1, directoriesScanned: 1 },
				incomplete: true,
				incompleteReason,
				skippedCount: 0,
			},
		});
		await createSettingsHandlers(h.deps).openScanLimitSetting({ command: 'openScanLimitSetting' });
		assert.deepEqual(executed, expected);
	});
}
