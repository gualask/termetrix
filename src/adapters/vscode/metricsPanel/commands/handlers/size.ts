import type { MessageToExtension } from '../../../types';
import { PANEL_COMMAND_ERRORS } from '../errors';
import { runPanelScanCommand } from '../metricsPanelCommandUtils';
import type { MetricsPanelCommandDeps, MetricsPanelCommandHandler } from '../types';

/** Requests a scan. The module's completion event is the single source of size updates. */
export async function startSizeScanForPanel(deps: MetricsPanelCommandDeps): Promise<void> {
	await runPanelScanCommand({
		deps,
		scanKind: 'size',
		error: PANEL_COMMAND_ERRORS.sizeScan,
		run: (rootPath) => deps.scanner.scan(rootPath),
	});
}

/**
 * Creates the handler map for size-scan commands (`refresh` and `cancelScan`).
 * @param deps - Panel command dependencies.
 */
export function createSizeHandlers(
	deps: MetricsPanelCommandDeps,
): Pick<Record<MessageToExtension['command'], MetricsPanelCommandHandler>, 'refresh' | 'cancelScan'> {
	return {
		refresh: () => startSizeScanForPanel(deps),
		cancelScan: (message) => {
			const { target } = message as Extract<MessageToExtension, { command: 'cancelScan' }>;
			if (target === 'size') deps.scanner.cancelCurrentScan();
			else if (target === 'loc') deps.locScanner.cancelCurrentScan();
		},
	};
}
