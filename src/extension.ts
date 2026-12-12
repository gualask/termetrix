import * as vscode from 'vscode';
import { NodeFsPort } from './adapters/node/nodeFsPort';
import { observeScanMemory } from './adapters/node/scanDiagnostics';
import { MetricsPanel } from './adapters/vscode/metricsPanel/metricsPanel';
import { ProjectSizeScanner } from './adapters/vscode/sizeScan/projectSizeScanner';
import { SelectionLinesStatusBarItem } from './adapters/vscode/statusBar/selectionLines/selectionLinesItem';
import { MetricsStatusBarItem } from './adapters/vscode/statusBar/sizeScan/metricsItem';
import { ScanRefreshStatusBarItem } from './adapters/vscode/statusBar/sizeScan/scanRefreshItem';
import { TerminalStatusBarItem } from './adapters/vscode/statusBar/terminalItem';
import { configManager, shouldAutoScanOnStartup } from './adapters/vscode/support/configManager';
import { COMMAND_IDS, METRICS_PANEL_VIEW_TYPE } from './adapters/vscode/support/constants';
import { logger } from './adapters/vscode/support/logger';
import { LOCScanner } from './modules/loc/api';
import { SizeScanner } from './modules/size/api';

/**
 * Creates the long-lived application services and adapters used by the extension.
 * @param context - VS Code extension context.
 * @returns Extension service instances.
 */
function createExtensionServices(context: vscode.ExtensionContext): {
	scanner: ProjectSizeScanner;
	metricsPanel: MetricsPanel;
	terminalItem: TerminalStatusBarItem;
	metricsItem: MetricsStatusBarItem;
	scanRefreshItem: ScanRefreshStatusBarItem;
	selectionLinesItem: SelectionLinesStatusBarItem;
} {
	// Services are created once per activation and disposed via `context.subscriptions`.
	const fs = new NodeFsPort();
	const sizeScanner = new SizeScanner({ fs, getConfig: () => configManager.getSizeScanConfig(), logger });
	const scanner = new ProjectSizeScanner(sizeScanner);
	const locScanner = new LOCScanner(fs);
	const metricsPanel = new MetricsPanel(scanner, locScanner, context.extensionUri);
	context.subscriptions.push({ dispose: observeScanMemory(sizeScanner, logger) });

	const terminalItem = new TerminalStatusBarItem();
	const metricsItem = new MetricsStatusBarItem(scanner);
	const scanRefreshItem = new ScanRefreshStatusBarItem(scanner);
	const selectionLinesItem = new SelectionLinesStatusBarItem();

	return { scanner, metricsPanel, terminalItem, metricsItem, scanRefreshItem, selectionLinesItem };
}

/**
 * Registers extension commands and returns their disposables.
 * @param params - Command registration dependencies.
 * @param params.scanner - Size scanner used by scan-related commands.
 * @param params.metricsPanel - Panel used by the open command.
 * @param params.terminalItem - Status bar item to open the terminal.
 * @returns Command disposables.
 */
function registerCommands(params: {
	scanner: ProjectSizeScanner;
	metricsPanel: MetricsPanel;
	terminalItem: TerminalStatusBarItem;
}): vscode.Disposable[] {
	const { scanner, metricsPanel, terminalItem } = params;

	// Commands are the public surface of the extension. Keep handlers small and delegate to services.
	const openMetricsPanelCmd = vscode.commands.registerCommand(COMMAND_IDS.openMetricsPanel, () => metricsPanel.show());

	const refreshScanCmd = vscode.commands.registerCommand(COMMAND_IDS.refreshScan, async () => {
		try {
			await scanner.scan();
		} catch (err) {
			logger.error('Refresh scan error', err);
		}
	});

	const cancelScanCmd = vscode.commands.registerCommand(COMMAND_IDS.cancelScan, () => {
		scanner.cancelCurrentScan();
	});

	const openTerminalCmd = vscode.commands.registerCommand(COMMAND_IDS.openTerminal, () => {
		terminalItem.openTerminal();
	});

	return [openMetricsPanelCmd, refreshScanCmd, cancelScanCmd, openTerminalCmd];
}

/**
 * Tracks active editor changes to keep the current scan root up to date.
 * @param params - Editor tracking dependencies.
 * @param params.scanner - Scanner to update when the active editor changes.
 * @returns Subscription disposable.
 */
function registerEditorTracking(params: { scanner: ProjectSizeScanner }): vscode.Disposable {
	const { scanner } = params;
	return vscode.window.onDidChangeActiveTextEditor((editor) => {
		if (!editor) return;
		// Root selection is tied to the active editor (multi-root workspaces).
		scanner.handleEditorChange(editor);
	});
}

/**
 * Performs the initial scan during activation (runs asynchronously).
 * @param params - Initial scan dependencies.
 * @param params.scanner - Scanner instance used to run the initial scan.
 * @returns void
 */
function runInitialScan(params: { scanner: ProjectSizeScanner }): void {
	const { scanner } = params;
	const { autoScanMode } = configManager.getScanSettings();
	if (!shouldAutoScanOnStartup(autoScanMode)) {
		return;
	}

	void scanner.scan().catch((err) => logger.error('Initial scan error', err));
}

/**
 * VS Code entry point called when the extension is activated.
 * @param context - VS Code extension context.
 * @returns void
 */
export function activate(context: vscode.ExtensionContext) {
	// Initialize logger early so all services can use it
	logger.initialize();
	logger.debug('Termetrix is now active');

	const { scanner, metricsPanel, terminalItem, metricsItem, scanRefreshItem, selectionLinesItem } =
		createExtensionServices(context);
	const commands = registerCommands({ scanner, metricsPanel, terminalItem });
	const editorTracking = registerEditorTracking({ scanner });
	const panelRestore = vscode.window.registerWebviewPanelSerializer(METRICS_PANEL_VIEW_TYPE, {
		deserializeWebviewPanel: async (panel) => metricsPanel.restore(panel),
	});

	// Apply status bar visibility settings and keep them in sync at runtime.
	const applyStatusBarConfig = () => {
		const { showTerminalButton, showSelectionLineCount } = configManager.getStatusBarConfig();
		terminalItem.setVisible(showTerminalButton);
		selectionLinesItem.setVisible(showSelectionLineCount);
	};
	const statusBarConfigSubscription = configManager.subscribeAndApply(applyStatusBarConfig);

	// Ensure everything is disposed on deactivation.
	context.subscriptions.push(
		terminalItem,
		metricsItem,
		scanRefreshItem,
		selectionLinesItem,
		metricsPanel,
		...commands,
		editorTracking,
		panelRestore,
		statusBarConfigSubscription,
		// Dispose scanner and logger on deactivation
		{ dispose: () => scanner.dispose() },
		{ dispose: () => logger.dispose() },
	);

	runInitialScan({ scanner });
}

/**
 * VS Code entry point called when the extension is deactivated.
 * @returns void
 */
export function deactivate() {
	// Cleanup handled by context.subscriptions
}
