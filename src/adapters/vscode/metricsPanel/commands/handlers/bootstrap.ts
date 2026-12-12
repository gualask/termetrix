import { configManager } from '../../../support/configManager';
import type { MessageToExtension } from '../../../types';
import { createBreakdownMessage, createUpdateMessage } from '../../messages';
import { getSyncedPanelRootOrSendNoRoot } from '../metricsPanelCommandUtils';
import type { MetricsPanelCommandDeps, MetricsPanelCommandHandler } from '../types';
import { startLocScanForPanel } from './loc';

function onReady(deps: MetricsPanelCommandDeps): void {
	const root = getSyncedPanelRootOrSendNoRoot(deps);
	if (!root) return;

	const cached = deps.scanner.getCachedResult(root);
	// Reflect any in-progress scan (e.g. startup scan still running when the panel opens).
	deps.sendMessage(
		createUpdateMessage({ hasRoot: true, scanResult: cached, isScanning: deps.scanner.isScanInProgress() }),
	);

	// Send cached breakdown immediately if available (full scan ran before panel opened).
	const breakdown = deps.scanner.getCachedBreakdown(root);
	if (breakdown) deps.sendMessage(createBreakdownMessage(breakdown));

	const panelConfig = configManager.getPanelConfig();
	if (panelConfig.autoScanLoc) void startLocScanForPanel(deps);
}

/**
 * Creates the handler map for the panel bootstrap phase (the `ready` command).
 * @param deps - Panel command dependencies.
 */
export function createBootstrapHandlers(
	deps: MetricsPanelCommandDeps,
): Pick<Record<MessageToExtension['command'], MetricsPanelCommandHandler>, 'ready'> {
	return {
		ready: () => onReady(deps),
	};
}
