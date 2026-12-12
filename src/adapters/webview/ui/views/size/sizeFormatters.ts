import { SIZE_BREAKDOWN_ROOT_SEGMENT, type SizeBreakdownEntry, type SizeBreakdownOthers } from '../../../protocol';
import { formatBytes, formatCount } from '../../utils';

function formatFolderCount(count: number): string {
	return `${formatCount(count)} ${count === 1 ? 'folder' : 'folders'}`;
}

export function validateShare(share?: number): { showShare: boolean; clampedShare: number } {
	const showShare = typeof share === 'number' && Number.isFinite(share);
	const clampedShare = showShare ? Math.max(0, Math.min(1, share!)) : 0;
	return { showShare, clampedShare };
}

export function formatBreakdownParentPath(value: string): string {
	return value === SIZE_BREAKDOWN_ROOT_SEGMENT ? 'Files in project root' : value;
}

export function formatBreakdownEntryName({ kind, path }: Pick<SizeBreakdownEntry, 'kind' | 'path'>): string {
	if (kind === 'folder') return path;
	return path === SIZE_BREAKDOWN_ROOT_SEGMENT ? 'direct files' : `direct files in ${path}`;
}

export function formatOthersName({ folders }: Pick<SizeBreakdownOthers, 'folders'>): string {
	if (folders === 0) return 'other files';
	return `others (${formatFolderCount(folders)})`;
}

export function formatLoadingLabel(
	isScanning: boolean,
	progressData: { bytesScanned: number; directoriesScanned: number } | null,
): string {
	if (isScanning) {
		if (!progressData) return 'Scanning…';
		return `Scanning… ${formatBytes(progressData.bytesScanned)} (${formatFolderCount(progressData.directoriesScanned)})`;
	}
	return 'Preparing…';
}

export function formatScanSummaryValue(
	metadata: { directoriesScanned: number; duration: number } | undefined,
	key: 'directoriesScanned' | 'duration',
): string {
	if (!metadata) return '—';
	if (key === 'directoriesScanned') return formatFolderCount(metadata.directoriesScanned);
	return `${(metadata.duration / 1000).toFixed(1)}s`;
}
