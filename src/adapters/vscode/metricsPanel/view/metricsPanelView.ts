import * as vscode from 'vscode';
import { METRICS_ICON_ID, METRICS_PANEL_TITLE, METRICS_PANEL_VIEW_TYPE } from '../../support/constants';
import type { MessageFromExtension } from '../../types';
import { getMetricsPanelHtml } from './metricsPanelHtml';

/**
 * Manages the VS Code webview panel instance for the metrics panel.
 * Single responsibility: create/reveal/dispose the panel and post messages to it.
 */
export class MetricsPanelView {
	private panel: vscode.WebviewPanel | undefined;

	constructor(private readonly extensionUri: vscode.Uri) {}

	/** Returns `true` when the webview panel is currently open. */
	isOpen(): boolean {
		return Boolean(this.panel);
	}

	/** Focuses the panel in the column it already occupies: passing a column would move it there. */
	reveal(): void {
		this.panel?.reveal();
	}

	/** Shows which workspace folder the metrics refer to, or the plain title when there is only one. */
	setRootLabel(label: string | undefined): void {
		if (this.panel) this.panel.title = label ? `${METRICS_PANEL_TITLE}: ${label}` : METRICS_PANEL_TITLE;
	}

	/**
	 * Opens a new panel beside the active editor.
	 * @returns The open panel.
	 */
	open(): vscode.WebviewPanel {
		this.closeDormantTabs();
		return this.load(
			vscode.window.createWebviewPanel(METRICS_PANEL_VIEW_TYPE, METRICS_PANEL_TITLE, vscode.ViewColumn.Beside, {
				...this.getWebviewOptions(),
				// Keep UI state when the panel is hidden; data is explicitly refreshed on scan end / user actions.
				retainContextWhenHidden: true,
				enableFindWidget: true,
			}),
		);
	}

	/**
	 * Makes a panel restored by VS Code the current one.
	 * @param panel - Restored panel, still without content.
	 * @returns The same panel.
	 */
	adopt(panel: vscode.WebviewPanel): vscode.WebviewPanel {
		// Its options still point to the folder of the extension version that created it.
		panel.webview.options = this.getWebviewOptions();
		return this.load(panel);
	}

	private load(panel: vscode.WebviewPanel): vscode.WebviewPanel {
		panel.webview.html = getMetricsPanelHtml(panel.webview, this.getWebviewUri());
		panel.iconPath = new vscode.ThemeIcon(METRICS_ICON_ID);

		this.panel = panel;
		panel.onDidDispose(() => {
			this.panel = undefined;
		});

		return panel;
	}

	/**
	 * After a window reload a background tab stays empty until the user shows it, and extensions
	 * cannot focus it: a new panel takes its place, so that two are never open.
	 */
	private closeDormantTabs(): void {
		const tabs = vscode.window.tabGroups.all
			.flatMap((group) => group.tabs)
			// VS Code adds its own prefix to the view type.
			.filter(
				({ input }) => input instanceof vscode.TabInputWebview && input.viewType.endsWith(METRICS_PANEL_VIEW_TYPE),
			);
		if (tabs.length > 0) void vscode.window.tabGroups.close(tabs, true);
	}

	private getWebviewUri(): vscode.Uri {
		return vscode.Uri.joinPath(this.extensionUri, 'out', 'webview');
	}

	private getWebviewOptions(): vscode.WebviewOptions {
		return { enableScripts: true, localResourceRoots: [this.getWebviewUri()] };
	}

	/**
	 * Sends a message to the webview. No-op when the panel is not open.
	 * @param message - Message to post.
	 */
	postMessage(message: MessageFromExtension): void {
		const panel = this.panel;
		if (!panel) return;
		void panel.webview.postMessage(message);
	}

	/** Disposes the webview panel and releases internal references. */
	dispose(): void {
		const panel = this.panel;
		this.panel = undefined;
		panel?.dispose();
	}
}
