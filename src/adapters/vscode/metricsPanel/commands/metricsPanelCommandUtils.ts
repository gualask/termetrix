import { logger } from '../../support/logger';
import type { MessageFromExtension, ScanKind } from '../../types';
import { createErrorMessage, createNoRootMessage } from '../messages';
import type { MetricsPanelSessionState } from '../state/metricsPanelSessionState';
import type { PanelCommandErrorSpec } from './errors';
import { resolvePanelTargetPath } from './panelTargetPath';

type PanelStateDeps = {
	isPanelOpen: () => boolean;
	scanner: { getCurrentRoot: () => string | undefined };
};

type PanelScanDeps = PanelStateDeps & {
	sendMessage: (message: MessageFromExtension) => void;
	sessionState: MetricsPanelSessionState;
};

/**
 * Returns the current root path for the panel, or undefined when the panel is not open.
 * @param deps - Minimal dependencies required to determine the current panel root.
 * @returns Root path when available.
 */
function getPanelRootPath(deps: PanelStateDeps): string | undefined {
	// Defensive: commands can arrive while the panel is closing.
	if (!deps.isPanelOpen()) return undefined;
	return deps.scanner.getCurrentRoot();
}

/**
 * Resolves a potentially relative path requested by the webview and validates it stays within the current root.
 * @param deps - Minimal dependencies required to validate panel state and root.
 * @param targetPath - Parsed path received from the webview.
 * @returns An absolute path within the root, or undefined when invalid/unavailable.
 */
export function resolvePanelPath(deps: PanelStateDeps, targetPath: string | undefined): string | undefined {
	const rootPath = getPanelRootPath(deps);
	if (!rootPath || !targetPath) return undefined;
	// Security: never allow the webview to request paths outside the project root.
	return resolvePanelTargetPath(rootPath, targetPath);
}

/**
 * Returns the synced root path for the panel, sending a `noRoot` message and returning
 * `undefined` when no root is available.
 * @param deps - Panel state and messaging dependencies.
 */
export function getSyncedPanelRootOrSendNoRoot(deps: PanelScanDeps): string | undefined {
	const rootPath = getPanelRootPath(deps);
	if (!rootPath) {
		deps.sendMessage(createNoRootMessage());
		return undefined;
	}
	deps.sessionState.syncPanelRootPath(rootPath);
	return rootPath;
}

/** Logs the cause of a failed command and tells the user what did not work. */
function reportCommandFailure(
	deps: { sendMessage: (message: MessageFromExtension) => void },
	error: PanelCommandErrorSpec,
	cause: unknown,
): void {
	logger.error(error.logLabel, cause);
	deps.sendMessage(createErrorMessage({ message: error.message }));
}

interface RunPanelParams {
	deps: {
		isPanelOpen: () => boolean;
		sendMessage: (message: MessageFromExtension) => void;
	};
	error: PanelCommandErrorSpec;
	run: () => Promise<unknown>;
}

interface RunPanelScanParams<TResult> {
	deps: PanelScanDeps;
	scanKind: ScanKind;
	error: PanelCommandErrorSpec;
	run: (rootPath: string) => Promise<TResult>;
	onBeforeRun?: (rootPath: string) => void;
	onSuccess?: (result: TResult, rootPath: string) => void;
	onError?: (rootPath: string, error: unknown) => void;
}

/**
 * Executes a plain command handler and reports failures back to the webview.
 * @returns Promise resolving once the handler completes.
 */
export async function runPanelCommand(params: RunPanelParams): Promise<void> {
	if (!params.deps.isPanelOpen()) return;
	try {
		await params.run();
	} catch (error) {
		if (params.deps.isPanelOpen()) reportCommandFailure(params.deps, params.error, error);
	}
}

/**
 * Executes a scan-scoped command handler: resolves root, gates on scan lifecycle, and reports
 * failures back to the webview.
 * @returns Promise resolving once the handler completes.
 */
export async function runPanelScanCommand<TResult>(params: RunPanelScanParams<TResult>): Promise<void> {
	if (!params.deps.isPanelOpen()) return;
	const rootPath = getSyncedPanelRootOrSendNoRoot(params.deps);
	if (!rootPath) return;
	const request = params.deps.sessionState.beginRequest(params.scanKind);
	if (!request) return;
	const isCurrent = () =>
		params.deps.isPanelOpen() &&
		params.deps.sessionState.isCurrentRequest(request, params.deps.scanner.getCurrentRoot());
	try {
		params.onBeforeRun?.(rootPath);
		const result = await params.run(rootPath);
		if (isCurrent()) params.onSuccess?.(result, rootPath);
	} catch (error) {
		if (!isCurrent()) return;
		reportCommandFailure(params.deps, params.error, error);
		params.onError?.(rootPath, error);
	} finally {
		params.deps.sessionState.finishRequest(request);
	}
}
