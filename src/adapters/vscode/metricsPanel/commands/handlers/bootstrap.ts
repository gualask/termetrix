import { configManager } from '../../../support/configManager';
import type { MessageToExtension } from '../../../types';
import { createSizeUpdateMessage } from '../../messages';
import { getSyncedPanelRootOrSendNoRoot } from '../metricsPanelCommandUtils';
import type { MetricsPanelCommandDeps, MetricsPanelCommandHandler } from '../types';
import { startLocScanForPanel } from './loc';

function onReady(deps: MetricsPanelCommandDeps): void {
	if (!getSyncedPanelRootOrSendNoRoot(deps)) return;

	// Covers a scan that ended before the panel opened and one still running.
	deps.sendMessage(createSizeUpdateMessage(deps.scanner));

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
