import type { ErrorData, LOCResult, MessageFromExtension, ProgressData, ViewData } from './types';

type MetricsPanelInternalState = {
	isReady: boolean;
	viewData: ViewData;
	locResult: LOCResult | null;
	isCalculatingLOC: boolean;
	progressData: ProgressData | null;
	error: ErrorData | null;
};

type MetricsPanelAction = { type: 'message'; message: MessageFromExtension } | { type: 'dismissError' };

export const initialMetricsPanelState: MetricsPanelInternalState = {
	isReady: false,
	viewData: { hasRoot: false, isScanning: false, scanResult: undefined },
	locResult: null,
	isCalculatingLOC: false,
	progressData: null,
	error: null,
};

function clearProgressData(state: MetricsPanelInternalState): MetricsPanelInternalState {
	return { ...state, progressData: null };
}

function beginSizeScan(state: MetricsPanelInternalState): MetricsPanelInternalState {
	const { scanResult, breakdown } = state.viewData;
	return clearProgressData({
		...state,
		viewData: {
			hasRoot: true,
			isScanning: true,
			// Clear incomplete state while preserving the last completed result and breakdown.
			scanResult: scanResult ? { ...scanResult, incomplete: false, incompleteReason: undefined } : undefined,
			breakdown,
		},
	});
}

function clearWorkspaceMetrics(state: MetricsPanelInternalState): MetricsPanelInternalState {
	return {
		...state,
		isReady: true,
		viewData: { hasRoot: false, isScanning: false, scanResult: undefined },
		progressData: null,
		isCalculatingLOC: false,
		locResult: null,
	};
}

function reducePanelMessage(
	state: MetricsPanelInternalState,
	message: MessageFromExtension,
): MetricsPanelInternalState {
	switch (message.type) {
		case 'scanStart':
			return beginSizeScan(state);
		case 'progress':
			return { ...state, progressData: message.data };
		case 'update':
			return clearProgressData({ ...state, isReady: true, viewData: message.data });
		case 'noRoot':
			return clearWorkspaceMetrics(state);
		case 'locScanStart':
			return { ...state, isCalculatingLOC: true };
		case 'locResult':
			return { ...state, locResult: message.data, isCalculatingLOC: false };
		case 'locScanCancelled':
			return { ...state, isCalculatingLOC: false };
		case 'error':
			// Any command can fail: scan state changes only through the scan's own messages.
			return { ...state, error: message.data };
		default:
			return state;
	}
}

export function metricsPanelReducer(
	state: MetricsPanelInternalState,
	action: MetricsPanelAction,
): MetricsPanelInternalState {
	if (action.type === 'dismissError') return { ...state, error: null };
	if (action.type !== 'message') return state;
	return reducePanelMessage(state, action.message);
}
