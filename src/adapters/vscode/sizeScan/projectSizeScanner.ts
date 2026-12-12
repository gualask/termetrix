import * as vscode from 'vscode';
import type { SizeScanner } from '../../../modules/size/api';
import { configManager, shouldAutoScanOnRootChange } from '../support/configManager';
import { PROGRESS_THROTTLE_MS } from '../support/constants';
import { logger } from '../support/logger';
import type { ProgressData, ScanResult, SizeBreakdownResult } from '../types';
import { AutoRefreshController } from './controller/autoRefreshController';
import { ProjectRootController } from './controller/projectRootController';
import { ScanEventEmitter } from './controller/scanEventEmitter';

/** Adapts editor roots, timers and VS Code events to the size module API. */
export class ProjectSizeScanner {
	private readonly rootController: ProjectRootController;
	private readonly autoRefreshController: AutoRefreshController;
	private readonly unsubscribe: () => void;
	private readonly _onScanStart = new vscode.EventEmitter<string>();
	private readonly _onProgress = new vscode.EventEmitter<ProgressData>();
	private readonly _onScanEnd = new vscode.EventEmitter<void>();
	private readonly _onRootChanged = new vscode.EventEmitter<string | undefined>();

	readonly onScanStart = this._onScanStart.event;
	readonly onProgress = this._onProgress.event;
	readonly onScanEnd = this._onScanEnd.event;
	readonly onRootChanged = this._onRootChanged.event;

	constructor(private readonly scanner: SizeScanner) {
		const events = new ScanEventEmitter(
			(root) => this._onScanStart.fire(root),
			(progress) => this._onProgress.fire(progress),
			() => this._onScanEnd.fire(),
			PROGRESS_THROTTLE_MS,
		);
		this.unsubscribe = scanner.subscribe({
			onScanStart: (root) => events.onScanStart(root),
			onProgress: (progress) => events.onProgress(progress),
			onScanEnd: () => events.onScanEnd(),
		});
		this.rootController = new ProjectRootController({
			onRootChanged: (root) => {
				this.cancelCurrentScan();
				this._onRootChanged.fire(root);
				if (shouldAutoScanOnRootChange(configManager.getScanSettings().autoScanMode)) this.backgroundScan(root);
			},
		});
		this.rootController.initializeFromActiveEditor();
		this.autoRefreshController = new AutoRefreshController({
			isScanning: () => this.isScanInProgress(),
			getCurrentRoot: () => this.getCurrentRoot(),
			refresh: () => this.backgroundScan(),
		});
		this.autoRefreshController.start();
	}

	private backgroundScan(rootPath?: string): void {
		void this.scan(rootPath).catch((error) => logger.error(`Background scan error: ${String(error)}`));
	}

	getCachedResult(rootPath: string): ScanResult | undefined {
		return this.scanner.getCachedResult(rootPath);
	}
	getCachedBreakdown(rootPath: string): SizeBreakdownResult | undefined {
		return this.scanner.getCachedBreakdown(rootPath);
	}
	getCurrentRoot(): string | undefined {
		return this.rootController.getCurrentRoot();
	}
	getCurrentRootLabel(): string | undefined {
		return this.rootController.getCurrentRootLabel();
	}
	isScanInProgress(): boolean {
		return this.scanner.isScanInProgress();
	}
	cancelCurrentScan(): void {
		this.scanner.cancelCurrentScan();
	}

	handleEditorChange(editor: vscode.TextEditor): void {
		this.rootController.handleEditorChange(editor, 200);
	}

	async scan(rootOverride?: string): Promise<ScanResult | undefined> {
		const root = rootOverride ?? this.getCurrentRoot();
		return root ? this.scanner.scan(root) : undefined;
	}

	dispose(): void {
		this.autoRefreshController.dispose();
		this.cancelCurrentScan();
		this.unsubscribe();
		this.rootController.dispose();
		this._onScanStart.dispose();
		this._onProgress.dispose();
		this._onScanEnd.dispose();
		this._onRootChanged.dispose();
	}
}
