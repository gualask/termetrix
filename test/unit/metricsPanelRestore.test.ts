import assert from 'node:assert/strict';
import test from 'node:test';
import * as vscode from 'vscode';
import { MetricsPanel } from '../../src/adapters/vscode/metricsPanel/metricsPanel';
import type { ProjectSizeScanner } from '../../src/adapters/vscode/sizeScan/projectSizeScanner';
import { METRICS_PANEL_VIEW_TYPE } from '../../src/adapters/vscode/support/constants';
import type { LOCScanner } from '../../src/modules/loc/api';

function createMetricsPanel(): MetricsPanel {
	const event = () => new vscode.EventEmitter<never>().event;
	const scanner = {
		onScanStart: event(),
		onProgress: event(),
		onScanEnd: event(),
		onRootChanged: event(),
		getCurrentRoot: () => '/workspace/app',
		getCurrentRootLabel: () => 'app',
	};
	const locScanner = { cancelCurrentScan: () => undefined };
	return new MetricsPanel(
		scanner as unknown as ProjectSizeScanner,
		locScanner as unknown as LOCScanner,
		{ fsPath: '/extensions/termetrix-new' } as vscode.Uri,
	);
}

/** A panel as VS Code hands it back after a reload: no content, options of the version that created it. */
function createRestoredPanel() {
	const disposed = new vscode.EventEmitter<void>();
	const panel = {
		title: 'Termetrix Metrics',
		visible: true,
		isDisposed: false,
		revealCount: 0,
		webview: {
			html: '',
			cspSource: 'vscode-webview:',
			options: { localResourceRoots: [{ fsPath: '/extensions/termetrix-old/out/webview' }] },
			asWebviewUri: (uri: { fsPath: string }) => uri.fsPath,
			onDidReceiveMessage: new vscode.EventEmitter<unknown>().event,
		},
		onDidChangeViewState: new vscode.EventEmitter<unknown>().event,
		onDidDispose: disposed.event,
		reveal: () => {
			panel.revealCount++;
		},
		dispose: () => {
			panel.isDisposed = true;
			disposed.fire();
		},
	};
	return panel;
}

const asPanel = (panel: ReturnType<typeof createRestoredPanel>) => panel as unknown as vscode.WebviewPanel;

test('panel restore: a panel brought back by VS Code gets its content from the running version', () => {
	const metricsPanel = createMetricsPanel();
	const panel = createRestoredPanel();
	metricsPanel.restore(asPanel(panel));

	assert.equal(panel.title, 'Termetrix Metrics: app');
	assert.match(panel.webview.html, /webview\.js/);
	assert.match(panel.webview.options.localResourceRoots[0]!.fsPath, /termetrix-new/);

	// Once closed it no longer counts as the open panel: the next one is accepted.
	panel.dispose();
	const next = createRestoredPanel();
	metricsPanel.restore(asPanel(next));
	assert.equal(next.isDisposed, false);
	assert.match(next.webview.html, /webview\.js/);
});

test('panel restore: a panel restored after another was opened gives way to it', () => {
	const metricsPanel = createMetricsPanel();
	const current = createRestoredPanel();
	const late = createRestoredPanel();
	metricsPanel.restore(asPanel(current));
	metricsPanel.restore(asPanel(late));

	assert.equal(late.isDisposed, true);
	assert.equal(current.isDisposed, false);
	assert.equal(current.revealCount, 1);
});

test('panel restore: opening the panel replaces the empty tab left in the background by a reload', (t) => {
	const dormant = { input: new vscode.TabInputWebview(`mainThreadWebview-${METRICS_PANEL_VIEW_TYPE}`) };
	const otherWebview = { input: new vscode.TabInputWebview('mainThreadWebview-markdown.preview') };
	const textFile = { input: {} };
	const closed: unknown[] = [];
	t.mock.property(vscode.window.tabGroups, 'all', [{ tabs: [textFile, dormant, otherWebview] }] as never);
	t.mock.method(vscode.window.tabGroups, 'close', async (tabs: unknown) => {
		closed.push(...(tabs as unknown[]));
		return true;
	});
	const created: Array<ReturnType<typeof createRestoredPanel>> = [];
	t.mock.method(vscode.window, 'createWebviewPanel', () => {
		const panel = createRestoredPanel();
		created.push(panel);
		return asPanel(panel);
	});

	const metricsPanel = createMetricsPanel();
	metricsPanel.show();
	assert.deepEqual(closed, [dormant]);

	metricsPanel.show();
	assert.equal(created.length, 1);
	assert.equal(created[0]!.revealCount, 1);
});
