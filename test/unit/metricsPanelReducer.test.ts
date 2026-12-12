import assert from 'node:assert/strict';
import test from 'node:test';

import { initialMetricsPanelState, metricsPanelReducer } from '../../src/adapters/webview/ui/metricsPanelReducer';

function makeScanResult(params: { rootPath: string; endTime: number }) {
	const { rootPath, endTime } = params;
	return {
		rootPath,
		totalBytes: 123,
		metadata: {
			startTime: endTime - 50,
			endTime,
			duration: 50,
			directoriesScanned: 10,
		},
		incomplete: false,
		incompleteReason: undefined,
		skippedCount: 0,
	};
}

function panelWithResults() {
	const scanResult = makeScanResult({ rootPath: '/repo', endTime: 1000 });
	const breakdown = { rootPath: '/repo', parents: [] };
	const state = metricsPanelReducer(initialMetricsPanelState, {
		type: 'message',
		message: { type: 'update', data: { hasRoot: true, isScanning: false, scanResult, breakdown } },
	});
	return { scanResult, breakdown, state };
}

test('metricsPanelReducer: an update replaces total and breakdown together', () => {
	const { state: previous } = panelWithResults();
	const scanResult = makeScanResult({ rootPath: '/repo', endTime: 2000 });
	const breakdown = { rootPath: '/repo', parents: [], hiddenParents: { count: 1, bytes: 123 } };

	const state = metricsPanelReducer(previous, {
		type: 'message',
		message: { type: 'update', data: { hasRoot: true, isScanning: false, scanResult, breakdown } },
	});
	assert.equal(state.viewData.scanResult, scanResult);
	assert.equal(state.viewData.breakdown, breakdown);
});

test('metricsPanelReducer: an update for a project not scanned yet removes the previous results', () => {
	const state = metricsPanelReducer(panelWithResults().state, {
		type: 'message',
		message: { type: 'update', data: { hasRoot: true, isScanning: false } },
	});
	assert.equal(state.viewData.hasRoot, true);
	assert.equal(state.viewData.scanResult, undefined);
	assert.equal(state.viewData.breakdown, undefined);
});

test('metricsPanelReducer: scanStart keeps the last results visible without their incomplete warning', () => {
	const { scanResult, breakdown, state: previous } = panelWithResults();
	let state = metricsPanelReducer(previous, {
		type: 'message',
		message: {
			type: 'update',
			data: {
				hasRoot: true,
				isScanning: false,
				scanResult: { ...scanResult, incomplete: true, incompleteReason: 'time_limit' },
				breakdown,
			},
		},
	});

	state = metricsPanelReducer(state, { type: 'message', message: { type: 'scanStart' } });
	assert.equal(state.viewData.isScanning, true);
	assert.equal(state.viewData.scanResult?.totalBytes, scanResult.totalBytes);
	assert.equal(state.viewData.scanResult?.incomplete, false);
	assert.equal(state.viewData.scanResult?.incompleteReason, undefined);
	assert.equal(state.viewData.breakdown, breakdown);
});

test('metricsPanelReducer: noRoot clears the size results', () => {
	const state = metricsPanelReducer(panelWithResults().state, { type: 'message', message: { type: 'noRoot' } });
	assert.equal(state.viewData.hasRoot, false);
	assert.equal(state.viewData.scanResult, undefined);
	assert.equal(state.viewData.breakdown, undefined);
});

test('metricsPanelReducer: noRoot clears locResult', () => {
	const locResult = { totalLines: 1000, scannedFiles: 50, skippedFiles: 2, byLanguage: {}, topFiles: [] };

	let state = metricsPanelReducer(initialMetricsPanelState, {
		type: 'message',
		message: { type: 'locResult', data: locResult },
	});
	assert.deepEqual(state.locResult, locResult);

	state = metricsPanelReducer(state, {
		type: 'message',
		message: { type: 'noRoot' },
	});
	assert.equal(state.locResult, null);
});

test('metricsPanelReducer: locScanCancelled clears isCalculatingLOC and preserves existing locResult', () => {
	const locResult = { totalLines: 1000, scannedFiles: 50, skippedFiles: 2, byLanguage: {}, topFiles: [] };

	let state = metricsPanelReducer(initialMetricsPanelState, {
		type: 'message',
		message: { type: 'locResult', data: locResult },
	});
	assert.equal(state.isCalculatingLOC, false);
	assert.deepEqual(state.locResult, locResult);

	// Start a new scan.
	state = metricsPanelReducer(state, { type: 'message', message: { type: 'locScanStart' } });
	assert.equal(state.isCalculatingLOC, true);

	// Cancel arrives.
	state = metricsPanelReducer(state, { type: 'message', message: { type: 'locScanCancelled' } });
	assert.equal(state.isCalculatingLOC, false);
	assert.deepEqual(state.locResult, locResult); // previous result preserved
});

test('metricsPanelReducer: locScanCancelled when no prior result leaves locResult null', () => {
	let state = metricsPanelReducer(initialMetricsPanelState, {
		type: 'message',
		message: { type: 'locScanStart' },
	});
	assert.equal(state.isCalculatingLOC, true);

	state = metricsPanelReducer(state, { type: 'message', message: { type: 'locScanCancelled' } });
	assert.equal(state.isCalculatingLOC, false);
	assert.equal(state.locResult, null);
});

test('metricsPanelReducer: noRoot clears isCalculatingLOC', () => {
	let state = metricsPanelReducer(initialMetricsPanelState, {
		type: 'message',
		message: { type: 'locScanStart' },
	});
	assert.equal(state.isCalculatingLOC, true);

	state = metricsPanelReducer(state, {
		type: 'message',
		message: { type: 'noRoot' },
	});
	assert.equal(state.isCalculatingLOC, false);
});

test('metricsPanelReducer: an error from another command leaves a running LOC scan in progress', () => {
	let state = metricsPanelReducer(initialMetricsPanelState, { type: 'message', message: { type: 'locScanStart' } });
	state = metricsPanelReducer(state, {
		type: 'message',
		message: { type: 'error', data: { message: 'Could not open file' } },
	});
	assert.equal(state.isCalculatingLOC, true);
	assert.equal(state.error?.message, 'Could not open file');
});
