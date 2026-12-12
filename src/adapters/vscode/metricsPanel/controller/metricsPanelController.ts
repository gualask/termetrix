import * as vscode from 'vscode';
import type { LOCScanner } from '../../../../modules/loc/api';
import type { ProjectSizeScanner } from '../../sizeScan/projectSizeScanner';
import { DisposableStore } from '../../support/disposableStore';
import { ScannerEventSubscription } from '../../support/scannerEvents';
import type { MessageToExtension, ProgressData } from '../../types';
import type { MetricsPanelCommandHandler } from '../commands/metricsPanelCommands';
import { dispatchMetricsPanelWebviewMessage } from '../commands/metricsPanelMessageRouter';
import {
	createBreakdownMessage,
	createNoRootMessage,
	createProgressMessage,
	createScanStartMessage,
	createUpdateMessage,
} from '../messages';
import type { MetricsPanelSessionState } from '../state/metricsPanelSessionState';
import type { MetricsPanelView } from '../view/metricsPanelView';

/**
 * Wires events and subscriptions for an open metrics panel.
 * Single responsibility: panel-lifetime subscriptions + message forwarding.
 */
export class MetricsPanelController implements vscode.Disposable {
	private readonly panelDisposables = new DisposableStore();

	constructor(
		private readonly deps: {
			scanner: Pick<
				ProjectSizeScanner,
				| 'onScanStart'
				| 'onProgress'
				| 'onScanEnd'
				| 'onRootChanged'
				| 'getCurrentRoot'
				| 'getCurrentRootLabel'
				| 'getCachedResult'
				| 'getCachedBreakdown'
				| 'isScanInProgress'
			>;
			locScanner: Pick<LOCScanner, 'cancelCurrentScan'>;
			view: Pick<MetricsPanelView, 'postMessage' | 'setRootLabel'>;
			sessionState: MetricsPanelSessionState;
			commandHandlers: Record<MessageToExtension['command'], MetricsPanelCommandHandler>;
			shouldAutoScanLoc: () => boolean;
		},
	) {}

	reset(): void {
		// Only LOC belongs to the panel. The size scan also feeds the status bar and must survive it.
		this.deps.locScanner.cancelCurrentScan();
		this.deps.sessionState.clearInternals();
		this.panelDisposables.clear();
	}

	attach(panel: {
		readonly visible: boolean;
		webview: Pick<vscode.Webview, 'onDidReceiveMessage'>;
		onDidChangeViewState: vscode.Event<unknown>;
		onDidDispose: vscode.Event<void>;
	}): void {
		this.panelDisposables.clear();
		this.deps.view.setRootLabel(this.deps.scanner.getCurrentRootLabel());

		// After a root change LOC is recounted only once the panel is visible: switching editors
		// between folders behind a hidden panel must not read source files for nobody.
		let isLocOutdated = false;
		const recountOutdatedLoc = () => {
			if (!isLocOutdated || !panel.visible) return;
			isLocOutdated = false;
			if (this.deps.shouldAutoScanLoc()) void this.deps.commandHandlers.calculateLOC({ command: 'calculateLOC' });
		};

		// Scanner progress events can be frequent; keep handlers minimal.
		const scanEvents = new ScannerEventSubscription(this.deps.scanner, {
			onScanStart: (rootPath) => this.handleScanStart(rootPath),
			onProgress: (progress) => this.handleProgress(progress),
			onScanEnd: () => this.handleScanEnd(),
		});

		const rootListener = this.deps.scanner.onRootChanged((root) => {
			this.deps.locScanner.cancelCurrentScan();
			this.deps.sessionState.clearInternals();
			if (root) this.deps.sessionState.syncPanelRootPath(root);
			this.deps.view.postMessage(createNoRootMessage());
			this.publishSizeState();
			this.deps.view.setRootLabel(this.deps.scanner.getCurrentRootLabel());
			isLocOutdated = Boolean(root);
			recountOutdatedLoc();
		});
		const viewStateListener = panel.onDidChangeViewState(recountOutdatedLoc);

		// Track the user's last active editor column so "openFile" doesn't steal focus from the webview.
		const activeEditorListener = vscode.window.onDidChangeActiveTextEditor((editor) => {
			this.deps.sessionState.updatePreferredEditorColumnFrom(editor);
		});

		// The dispatcher validates message shape; handlers are the only entry points into VS Code APIs.
		const webviewMessageListener = panel.webview.onDidReceiveMessage(
			(message) => void dispatchMetricsPanelWebviewMessage(message, this.deps.commandHandlers),
		);

		const disposeListener = panel.onDidDispose(() => this.reset());

		this.panelDisposables.add(
			vscode.Disposable.from(
				scanEvents,
				rootListener,
				viewStateListener,
				activeEditorListener,
				webviewMessageListener,
				disposeListener,
			),
		);
	}

	private handleScanStart(rootPath: string): void {
		// If the scan root changes, invalidate scan internals from the previous root.
		this.deps.sessionState.syncPanelRootPath(rootPath);
		// UI updates for scan start/progress do not require full cached state.
		this.deps.view.postMessage(createScanStartMessage());
	}

	private handleProgress(progress: ProgressData): void {
		this.deps.view.postMessage(createProgressMessage(progress));
	}

	private handleScanEnd(): void {
		this.publishSizeState();
	}

	private publishSizeState(): void {
		const root = this.deps.scanner.getCurrentRoot();
		const scanResult = root ? this.deps.scanner.getCachedResult(root) : undefined;
		this.deps.view.postMessage(
			createUpdateMessage({ hasRoot: Boolean(root), scanResult, isScanning: this.deps.scanner.isScanInProgress() }),
		);
		const breakdown = root ? this.deps.scanner.getCachedBreakdown(root) : undefined;
		if (breakdown) this.deps.view.postMessage(createBreakdownMessage(breakdown));
	}

	dispose(): void {
		this.reset();
	}
}
