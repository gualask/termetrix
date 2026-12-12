import type * as vscode from 'vscode';
import type { LOCScanner } from '../../../../modules/loc/api';
import type { ProjectSizeScanner } from '../../sizeScan/projectSizeScanner';
import type { MessageFromExtension, MessageToExtension } from '../../types';
import type { MetricsPanelSessionState } from '../state/metricsPanelSessionState';

/**
 * Metrics panel command handler signature.
 */
export type MetricsPanelCommandHandler = (message: MessageToExtension) => void | Promise<void>;

/**
 * Command handler dependencies for metrics panel messages.
 */
export interface MetricsPanelCommandDeps {
	scanner: Pick<
		ProjectSizeScanner,
		'scan' | 'cancelCurrentScan' | 'getCurrentRoot' | 'getCachedResult' | 'getCachedBreakdown' | 'isScanInProgress'
	>;
	locScanner: Pick<LOCScanner, 'scan' | 'cancelCurrentScan'>;
	sessionState: MetricsPanelSessionState;
	isPanelOpen: () => boolean;
	getPreferredEditorColumn: () => vscode.ViewColumn | undefined;
	sendMessage: (message: MessageFromExtension) => void;
}
