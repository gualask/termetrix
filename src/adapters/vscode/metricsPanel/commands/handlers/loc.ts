import type { MessageToExtension } from '../../../types';
import { createLocResultMessage, createLocScanCancelledMessage, createLocScanStartMessage } from '../../messages';
import { PANEL_COMMAND_ERRORS } from '../errors';
import { runPanelScanCommand } from '../metricsPanelCommandUtils';
import type { MetricsPanelCommandDeps, MetricsPanelCommandHandler } from '../types';

/** Publishes LOC only while its originating panel request is still current. */
export async function startLocScanForPanel(deps: MetricsPanelCommandDeps): Promise<void> {
	await runPanelScanCommand({
		deps,
		scanKind: 'loc',
		error: PANEL_COMMAND_ERRORS.locScan,
		onBeforeRun: () => deps.sendMessage(createLocScanStartMessage()),
		run: (rootPath) => deps.locScanner.scan(rootPath),
		onError: () => deps.sendMessage(createLocScanCancelledMessage()),
		onSuccess: (result) => deps.sendMessage(result ? createLocResultMessage(result) : createLocScanCancelledMessage()),
	});
}

export function createLocHandlers(
	deps: MetricsPanelCommandDeps,
): Pick<Record<MessageToExtension['command'], MetricsPanelCommandHandler>, 'calculateLOC'> {
	return { calculateLOC: () => startLocScanForPanel(deps) };
}
