import assert from 'node:assert/strict';
import test from 'node:test';
import { MetricsPanelSessionState } from '../../src/adapters/vscode/metricsPanel/state/metricsPanelSessionState';

const ROOT = '/tmp/termetrix-a';

test('panel session: duplicate requests coalesce until the current request finishes', () => {
	const state = new MetricsPanelSessionState();
	state.syncPanelRootPath(ROOT);
	const request = state.beginRequest('size');
	assert.ok(request);
	assert.equal(state.beginRequest('size'), undefined);
	state.finishRequest(request);
	assert.ok(state.beginRequest('size'));
});

test('panel session: close and reopen invalidates old callbacks even on the same root', () => {
	const state = new MetricsPanelSessionState();
	state.syncPanelRootPath(ROOT);
	const old = state.beginRequest('loc')!;
	state.clearInternals();
	state.syncPanelRootPath(ROOT);
	const current = state.beginRequest('loc')!;
	state.finishRequest(old);
	assert.equal(state.isCurrentRequest(old, ROOT), false);
	assert.equal(state.isCurrentRequest(current, ROOT), true);
});

test('panel session: switching roots invalidates pending requests, equivalent paths do not', () => {
	const state = new MetricsPanelSessionState();
	state.syncPanelRootPath(ROOT);
	const request = state.beginRequest('loc')!;
	state.syncPanelRootPath(`${ROOT}/.`);
	assert.equal(state.isCurrentRequest(request, ROOT), true);
	state.syncPanelRootPath('/tmp/termetrix-b');
	assert.equal(state.isCurrentRequest(request, ROOT), false);
	assert.ok(state.beginRequest('loc'));
});
