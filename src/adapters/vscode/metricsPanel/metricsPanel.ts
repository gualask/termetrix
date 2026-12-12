import type * as vscode from 'vscode';
import type { LOCScanner } from '../../../modules/loc/api';
import type { ProjectSizeScanner } from '../sizeScan/projectSizeScanner';
import { configManager } from '../support/configManager';
import { createMetricsPanelCommandHandlers, type MetricsPanelCommandDeps } from './commands/metricsPanelCommands';
import { MetricsPanelController } from './controller/metricsPanelController';
import { MetricsPanelSessionState } from './state/metricsPanelSessionState';
import { MetricsPanelView } from './view/metricsPanelView';

/**
 * Webview panel orchestrator for project metrics visualization.
 * Lives in the VS Code adapter (host-side only).
 */
export class MetricsPanel implements vscode.Disposable {
	private readonly commandHandlers: ReturnType<typeof createMetricsPanelCommandHandlers>;
	private readonly sessionState = new MetricsPanelSessionState();
	private readonly view: MetricsPanelView;
	private readonly controller: MetricsPanelController;

	/**
	 * Creates a metrics panel controller.
	 * @param scanner - Scanner used for size scans and breakdown computation.
	 * @param extensionUri - Extension URI used to resolve webview asset paths.
	 */
	constructor(
		private readonly scanner: ProjectSizeScanner,
		private readonly locScanner: LOCScanner,
		extensionUri: vscode.Uri,
	) {
		this.view = new MetricsPanelView(extensionUri);
		this.commandHandlers = createMetricsPanelCommandHandlers(this.createCommandDeps());
		this.controller = new MetricsPanelController({
			scanner: this.scanner,
			locScanner: this.locScanner,
			view: this.view,
			sessionState: this.sessionState,
			commandHandlers: this.commandHandlers,
			shouldAutoScanLoc: () => configManager.getPanelConfig().autoScanLoc,
		});
	}

	/**
	 * Builds the dependency object consumed by metrics panel command handlers.
	 * @returns Command handler dependencies bound to this panel instance.
	 */
	private createCommandDeps(): MetricsPanelCommandDeps {
		return {
			scanner: this.scanner,
			locScanner: this.locScanner,
			sessionState: this.sessionState,
			isPanelOpen: () => this.view.isOpen(),
			getPreferredEditorColumn: () => this.sessionState.getPreferredEditorColumn(),
			sendMessage: (message) => this.view.postMessage(message),
		};
	}

	/** Focuses the panel, opening it first when there is none. */
	show(): void {
		if (this.view.isOpen()) this.view.reveal();
		else this.controller.attach(this.view.open());
	}

	/**
	 * Takes over a panel that VS Code brings back after a window reload.
	 * @param panel - Restored panel, still without content.
	 */
	restore(panel: vscode.WebviewPanel): void {
		if (this.view.isOpen()) {
			// The user opened another panel while VS Code was still restoring this one.
			panel.dispose();
			this.view.reveal();
		} else {
			this.controller.attach(this.view.adopt(panel));
		}
	}

	/**
	 * Disposes the panel and all subscriptions.
	 * @returns void
	 */
	dispose(): void {
		this.controller.dispose();
		this.view.dispose();
	}
}
