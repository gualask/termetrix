import * as vscode from 'vscode';
import { formatCount, formatIncompleteReason } from '../../../presentation/formatters';
import { METRICS_ICON_ID, SCANNING_PROJECT_LABEL } from '../../support/constants';
import type { ProgressData, ScanResult } from '../../types';

const METRICS_ICON = `$(${METRICS_ICON_ID})`;

export type MetricsStatusBarRenderInput = {
	rootPath: string | undefined;
	/** Workspace folder name, set only when the workspace holds several folders. */
	rootLabel?: string;
	scanResult: ScanResult | undefined;
	isScanning: boolean;
	progress: ProgressData | undefined;
};

export type MetricsStatusBarRenderOutput = {
	text: string;
	tooltip: string | vscode.MarkdownString;
};

function formatDateTime(timestamp: number): string {
	return new Date(timestamp).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

/**
 * Renders metrics status bar content from current scan state.
 * Single responsibility: status bar text/tooltip formatting.
 */
export class MetricsStatusBarRenderer {
	constructor(private readonly formatBytes: (bytes: number) => string) {}

	render(input: MetricsStatusBarRenderInput): MetricsStatusBarRenderOutput {
		const { rootPath, rootLabel, scanResult, isScanning, progress } = input;

		if (!rootPath) {
			return { text: `${METRICS_ICON} —`, tooltip: 'No project root detected' };
		}

		if (isScanning) return this.renderWithProgress(progress);
		return this.renderIdle(scanResult, rootLabel);
	}

	/**
	 * Creates a rich tooltip with detailed scan information.
	 * @param scanResult - Last completed scan result.
	 * @param rootLabel - Workspace folder name, when several folders are open.
	 * @returns Rich MarkdownString tooltip.
	 */
	private createRichTooltip(scanResult: ScanResult, rootLabel: string | undefined): vscode.MarkdownString {
		// Theme icons are opt-in: without them `$(warning)` is shown as text.
		const tooltip = new vscode.MarkdownString(undefined, true);

		if (rootLabel) tooltip.appendMarkdown('**Folder**: ').appendText(rootLabel).appendMarkdown('\n\n');

		// Header with project size
		tooltip.appendMarkdown(`**Project Size**: ${this.formatBytes(scanResult.totalBytes)}\n\n`);

		// Scan metadata
		// Absolute time: the tooltip is built once per scan, so a relative age would freeze at "just now".
		tooltip.appendMarkdown(`**Last scan**: ${formatDateTime(scanResult.metadata.endTime)}\n\n`);

		// Scan details
		tooltip.appendMarkdown(`**Folders scanned**: ${formatCount(scanResult.metadata.directoriesScanned)}\n\n`);
		tooltip.appendMarkdown(`**Duration**: ${(scanResult.metadata.duration / 1000).toFixed(1)}s\n\n`);

		// Warning for incomplete scans
		if (scanResult.incomplete) {
			tooltip.appendMarkdown(`$(warning) ${formatIncompleteReason(scanResult.incompleteReason)}\n\n`);
		}

		// Skipped directories info
		if (scanResult.skippedCount > 0) {
			tooltip.appendMarkdown(`$(info) Skipped ${formatCount(scanResult.skippedCount)} unreadable entries\n\n`);
		}

		// Call to action
		tooltip.appendMarkdown(`---\n\n`);
		tooltip.appendMarkdown(`Click to view detailed breakdown`);

		return tooltip;
	}

	private renderWithProgress(progress: ProgressData | undefined): MetricsStatusBarRenderOutput {
		const bytesText = progress && progress.bytesScanned > 0 ? this.formatBytes(progress.bytesScanned) : '...';
		return {
			text: `${METRICS_ICON} ${bytesText}`,
			tooltip: SCANNING_PROJECT_LABEL,
		};
	}

	private renderIdle(scanResult: ScanResult | undefined, rootLabel: string | undefined): MetricsStatusBarRenderOutput {
		if (!scanResult) {
			return {
				text: `${METRICS_ICON} —`,
				tooltip: 'No scan yet (click to open Metrics Panel)',
			};
		}

		let text = `${METRICS_ICON} ${this.formatBytes(scanResult.totalBytes)}`;
		if (scanResult.incomplete) text += ' $(warning)';

		return {
			text,
			tooltip: this.createRichTooltip(scanResult, rootLabel),
		};
	}
}
