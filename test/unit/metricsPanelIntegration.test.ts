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

function panelHarness(fs: FsPort, { autoScanLoc = false } = {}) {
	let rootLabel: string | undefined;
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
		getCurrentRootLabel: () => path.basename(root),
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
		view: {
			postMessage: sendMessage,
			setRootLabel: (label) => {
				rootLabel = label;
			},
		},
		commandHandlers: handlers,
		shouldAutoScanLoc: () => autoScanLoc,
	});
	const viewState = new EventEmitter<void>();
	const closed = new EventEmitter<void>();
	const panel = {
		visible: true,
		webview: { onDidReceiveMessage: new EventEmitter<unknown>().event },
		onDidChangeViewState: viewState.event,
		onDidDispose: closed.event,
	};
	controller.attach(panel);
	return {
		size,
		handlers,
		messages,
		getState: () => state,
		getRootLabel: () => rootLabel,
		setVisible: (visible: boolean) => {
			panel.visible = visible;
			viewState.fire();
		},
		close: () => closed.fire(),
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
		['scanStart', 'update'],
	);
	const previous = h.getState().viewData.scanResult;
	const breakdown = h.getState().viewData.breakdown;
	delay = true;
	const refresh = h.handlers.refresh({ command: 'refresh' });
	await entered.promise;
	assert.equal(h.getState().viewData.isScanning, true);
	await h.handlers.cancelScan({ command: 'cancelScan', target: 'size' });
	stat.resolve({ size: 999 });
	await refresh;
	assert.equal(h.getState().viewData.isScanning, false);
	assert.deepEqual(h.getState().viewData.scanResult, previous);
	assert.deepEqual(h.getState().viewData.breakdown, breakdown);
	assert.equal(h.messages.filter((m) => m.type === 'update').length, 2);
});

test('panel integration: total and breakdown on screen always come from the same scan', async (t) => {
	let size = 42;
	const h = panelHarness(fileFs({ stat: async () => ({ size }) }));
	t.after(h.dispose);
	await h.size.scan(ROOT);
	size = 1000;
	await h.size.scan(ROOT);

	let state = initialMetricsPanelState;
	const shown = h.messages.map((message) => {
		state = metricsPanelReducer(state, { type: 'message', message });
		const { scanResult, breakdown } = state.viewData;
		return [scanResult?.totalBytes, breakdown?.parents.reduce((sum, parent) => sum + parent.bytes, 0)];
	});
	for (const [total, listed] of shown) assert.equal(total, listed);
	assert.deepEqual(shown.at(-1), [1000, 1000]);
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
	assert.equal(h.getState().viewData.hasRoot, true);
	assert.equal(h.getRootLabel(), 'b');
	await h.size.scan(next);
	assert.equal(h.getState().viewData.scanResult?.rootPath, next);
	assert.equal(h.getState().viewData.breakdown?.rootPath, next);
});

/** A filesystem whose size scan blocks on the first stat until released. */
function blockedStatFs() {
	const entered = deferred<void>();
	const stat = deferred<{ size: number }>();
	const fs = fileFs({
		stat: async () => {
			entered.resolve();
			return stat.promise;
		},
	});
	return { fs, entered: entered.promise, release: () => stat.resolve({ size: 42 }) };
}

test('panel integration: cancelling the first scan keeps the project root available', async (t) => {
	const { fs, entered, release } = blockedStatFs();
	const h = panelHarness(fs);
	t.after(h.dispose);
	const refresh = h.handlers.refresh({ command: 'refresh' });
	await entered;
	await h.handlers.cancelScan({ command: 'cancelScan', target: 'size' });
	release();
	await refresh;
	assert.deepEqual(h.getState().viewData, {
		hasRoot: true,
		isScanning: false,
		scanResult: undefined,
		breakdown: undefined,
	});
});

test('panel integration: closing the panel lets the size scan finish for the status bar', async (t) => {
	const { fs, entered, release } = blockedStatFs();
	const h = panelHarness(fs);
	t.after(h.dispose);
	const scan = h.size.scan(ROOT);
	await entered;
	h.close();
	release();
	await scan;
	assert.equal(h.size.getCachedResult(ROOT)?.totalBytes, 42);
});

test('panel integration: a root change recounts LOC once, and only when the panel is visible', async (t) => {
	let sourceReads = 0;
	const base = fileFs();
	const counted = deferred<void>();
	const h = panelHarness(
		fileFs({
			readFile: async (file, encoding) => {
				const content = await base.readFile(file, encoding);
				sourceReads++;
				counted.resolve();
				return content;
			},
		}),
		{ autoScanLoc: true },
	);
	t.after(h.dispose);

	h.setVisible(false);
	h.setRoot(path.resolve('workspace/b'));
	h.setRoot(path.resolve('workspace/c'));
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(sourceReads, 0);

	h.setVisible(true);
	await counted.promise;
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(h.getState().locResult?.totalLines, 1);

	h.setVisible(false);
	h.setVisible(true);
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(sourceReads, 1);
});
