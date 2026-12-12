import * as vscode from 'vscode';
import { isScanLimit, SCAN_LIMIT_OPTIONS } from '../../../../../modules/size/contracts/scan';
import { CONFIG_KEYS, CONFIG_SECTION_IDS, VSCODE_COMMAND_IDS } from '../../../support/constants';
import type { MessageToExtension } from '../../../types';
import { PANEL_COMMAND_ERRORS } from '../errors';
import { runPanelCommand } from '../metricsPanelCommandUtils';
import type { MetricsPanelCommandDeps, MetricsPanelCommandHandler } from '../types';

async function onOpenScanLimitSetting(deps: MetricsPanelCommandDeps): Promise<void> {
	// The setting comes from the scan on screen, not from the webview, which must not choose what to open.
	const root = deps.scanner.getCurrentRoot();
	const reason = root ? deps.scanner.getCachedResult(root)?.incompleteReason : undefined;
	if (!isScanLimit(reason)) return;
	const setting = `${CONFIG_SECTION_IDS.scan}.${CONFIG_KEYS.scan[SCAN_LIMIT_OPTIONS[reason]]}`;

	await runPanelCommand({
		deps,
		error: PANEL_COMMAND_ERRORS.openSetting,
		run: async () => vscode.commands.executeCommand(VSCODE_COMMAND_IDS.openSettings, `@id:${setting}`),
	});
}

export function createSettingsHandlers(
	deps: MetricsPanelCommandDeps,
): Pick<Record<MessageToExtension['command'], MetricsPanelCommandHandler>, 'openScanLimitSetting'> {
	return {
		openScanLimitSetting: () => onOpenScanLimitSetting(deps),
	};
}
