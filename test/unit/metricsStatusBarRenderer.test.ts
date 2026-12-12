import assert from 'node:assert/strict';
import test from 'node:test';
import type * as vscode from 'vscode';
import { formatBytes } from '../../src/adapters/presentation/formatters';
import { MetricsStatusBarRenderer } from '../../src/adapters/vscode/statusBar/sizeScan/metricsStatusBarRenderer';

const END_TIME = new Date(2026, 11, 12, 10, 46).getTime();

function renderTooltip(rootLabel?: string): string {
	const { tooltip } = new MetricsStatusBarRenderer(formatBytes).render({
		rootPath: '/repo',
		rootLabel,
		isScanning: false,
		progress: undefined,
		scanResult: {
			rootPath: '/repo',
			totalBytes: 2048,
			metadata: { startTime: END_TIME - 50, endTime: END_TIME, duration: 50, directoriesScanned: 20_749 },
			incomplete: false,
			skippedCount: 0,
		},
	});
	return (tooltip as vscode.MarkdownString).value;
}

test('status bar tooltip: the scan time stays true however long the tooltip lives', (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: END_TIME });
	const atScanEnd = renderTooltip();
	t.mock.timers.setTime(END_TIME + 5 * 3_600_000);
	assert.equal(renderTooltip(), atScanEnd);
	assert.match(atScanEnd, /46/);
});

test('status bar tooltip: names the folder only when a label is given', () => {
	assert.match(renderTooltip('api'), /\*\*Folder\*\*: api/);
	assert.doesNotMatch(renderTooltip(), /\*\*Folder\*\*/);
});

test('status bar tooltip: counts do not depend on the system locale', () => {
	assert.match(renderTooltip(), /20,749/);
});

test('status bar tooltip: the incomplete-scan warning is rendered as an icon', () => {
	const { tooltip } = new MetricsStatusBarRenderer(formatBytes).render({
		rootPath: '/repo',
		isScanning: false,
		progress: undefined,
		scanResult: {
			rootPath: '/repo',
			totalBytes: 2048,
			metadata: { startTime: END_TIME, endTime: END_TIME, duration: 0, directoriesScanned: 300 },
			incomplete: true,
			incompleteReason: 'dir_limit',
			skippedCount: 0,
		},
	});
	const { value, supportThemeIcons } = tooltip as vscode.MarkdownString;
	assert.match(value, /\$\(warning\)/);
	assert.equal(supportThemeIcons, true);
});
