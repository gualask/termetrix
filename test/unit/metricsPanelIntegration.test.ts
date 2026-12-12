import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { createMetricsPanelCommandHandlers } from '../../src/adapters/vscode/metricsPanel/commands/metricsPanelCommands';
import { MetricsPanelController } from '../../src/adapters/vscode/metricsPanel/controller/metricsPanelController';
import { MetricsPanelSessionState } from '../../src/adapters/vscode/metricsPanel/state/metricsPanelSessionState';
import type { MessageFromExtension, ProgressData } from '../../src/adapters/webview/protocol';
import { initialMetricsPanelState, metricsPanelReducer } from '../../src/adapters/webview/ui/metricsPanelReducer';
import { LOCScanner } from '../../src/modules/loc/api';
import { SIZE_SCAN_DEFAULTS, SizeScanner } from '../../src/modules/size/api';
import type { FsPort } from '../../src/shared/ports/fsPort';
import { deferred, fileFs } from '../support/scanFixtures';
import { EventEmitter } from '../support/vscode';

const ROOT = path.resolve('workspace/a');

function panelHarness(fs: FsPort) {
	const size = new SizeScanner({ fs, getConfig: () => ({ ...SIZE_SCAN_DEFAULTS }) });
	const start = new EventEmitter<string>();
	const progress = new EventEmitter<ProgressData>();
	const end = new EventEmitter<void>();
	const rootChanged = new EventEmitter<string | undefined>();
	const unsubscribe = size.subscribe({
		onScanStart: (root) => start.fire(root),
		onProgress: (value) => progress.fire(value),
		onScanEnd: () => end.fire(),
	});
	let root = ROOT;
	const scanner = {
		onScanStart: start.event,
		onProgress: progress.event,
		onScanEnd: end.event,
		onRootChanged: rootChanged.event,
		scan: (override?: string) => size.scan(override ?? root),
		getCurrentRoot: () => root,
		getCachedResult: (root: string) => size.getCachedResult(root),
		getCachedBreakdown: (root: string) => size.getCachedBreakdown(root),
		isScanInProgress: () => size.isScanInProgress(),
		cancelCurrentScan: () => size.cancelCurrentScan(),
	};
	const messages: MessageFromExtension[] = [];
	let state = initialMetricsPanelState;
	const sendMessage = (message: MessageFromExtension) => {
		messages.push(message);
		state = metricsPanelReducer(state, { type: 'message', message });
	};
	const sessionState = new MetricsPanelSessionState();
	const locScanner = new LOCScanner(fs);
	const handlers = createMetricsPanelCommandHandlers({
		scanner,
		locScanner,
		sessionState,
		isPanelOpen: () => true,
		getPreferredEditorColumn: () => undefined,
		sendMessage,
	});
	const controller = new MetricsPanelController({
		scanner,
		locScanner,
		sessionState,
		view: { postMessage: sendMessage },
		commandHandlers: handlers,
	});
	controller.attach({
		webview: { onDidReceiveMessage: new EventEmitter<unknown>().event },
		onDidDispose: new EventEmitter<void>().event,
	});
	return {
		size,
		handlers,
		messages,
		getState: () => state,
		setRoot: (next: string) => {
			root = next;
			rootChanged.fire(root);
		},
		dispose: () => {
			controller.dispose();
			unsubscribe();
		},
	};
}

test('panel integration: manual refresh publishes one authoritative update and cancellation restores it', async (t) => {
	let delay = false;
	const entered = deferred<void>();
	const stat = deferred<{ size: number }>();
	const h = panelHarness(
		fileFs({
			stat: async () => {
				if (!delay) return { size: 42 };
				entered.resolve();
				return stat.promise;
			},
		}),
	);
	t.after(h.dispose);
	await h.handlers.refresh({ command: 'refresh' });
	assert.equal(h.getState().viewData.scanResult?.totalBytes, 42);
	assert.deepEqual(
		h.messages.filter((m) => m.type !== 'progress').map((m) => m.type),
		['scanStart', 'update', 'deepScanResult'],
	);
	const previous = h.getState().viewData.scanResult;
	const breakdown = h.getState().breakdown;
	delay = true;
	const refresh = h.handlers.refresh({ command: 'refresh' });
	await entered.promise;
	assert.equal(h.getState().viewData.isScanning, true);
	await h.handlers.cancelScan({ command: 'cancelScan', target: 'size' });
	stat.resolve({ size: 999 });
	await refresh;
	assert.equal(h.getState().viewData.isScanning, false);
	assert.deepEqual(h.getState().viewData.scanResult, previous);
	assert.deepEqual(h.getState().breakdown, breakdown);
	assert.equal(h.messages.filter((m) => m.type === 'update').length, 2);
});

test('panel integration: background scans publish through the same path, and root changes clear previous metrics', async (t) => {
	const h = panelHarness(fileFs());
	t.after(h.dispose);
	await h.size.scan(ROOT);
	await h.handlers.calculateLOC({ command: 'calculateLOC' });
	assert.equal(h.getState().locResult?.totalLines, 1);
	const next = path.resolve('workspace/b');
	h.setRoot(next);
	assert.equal(h.getState().locResult, null);
	assert.equal(h.getState().viewData.scanResult, undefined);
	await h.size.scan(next);
	assert.equal(h.getState().viewData.scanResult?.rootPath, next);
	assert.equal(h.getState().breakdown?.rootPath, next);
});
