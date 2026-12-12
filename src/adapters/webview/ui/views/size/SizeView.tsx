import {
	ChevronDown,
	ChevronRight,
	Clock,
	Folder,
	FolderX,
	HardDrive,
	LoaderCircle,
	RefreshCw,
	Square,
	Timer,
	TriangleAlert,
} from 'lucide-preact';
import { isScanLimit } from '../../../protocol';
import { EmptyState } from '../../components/EmptyState';
import { IconButton } from '../../components/IconButton';
import { InfoTooltip } from '../../components/InfoTooltip';
import { LoadingState } from '../../components/LoadingState';
import { MetricsHeader } from '../../components/MetricsHeader';
import { ViewLayout } from '../../components/ViewLayout';
import { useRelativeTime } from '../../hooks/useRelativeTime';
import type { ProgressData, ViewData } from '../../types';
import { formatBytes, formatCount, formatIncompleteReason } from '../../utils';
import { SizeChart } from './SizeChart';
import { formatLoadingLabel, formatScanSummaryValue } from './sizeFormatters';

const SIZE_TOOLTIP_LINES = ['Top folders by disk usage', 'Only the heaviest are listed'];

interface Props {
	viewData: ViewData;
	progressData: ProgressData | null;
	isCollapsed: boolean;
	onRefreshOrCancelScan: () => void;
	onRevealInExplorer: (path: string) => void;
	onOpenScanLimitSetting: () => void;
	onToggleCollapse: () => void;
}

// --- Sub-components ---

function buildScanSummary(viewData: ViewData, scannedLabel: string | undefined, loadingLabel: string) {
	const { scanResult, isScanning } = viewData;
	return [
		{
			title: 'Folders scanned',
			icon: <Folder size={14} aria-hidden="true" />,
			content: formatScanSummaryValue(scanResult?.metadata, 'directoriesScanned'),
		},
		{
			title: 'Scan duration',
			icon: <Timer size={14} aria-hidden="true" />,
			content: formatScanSummaryValue(scanResult?.metadata, 'duration'),
		},
		...(scanResult?.skippedCount && scanResult.skippedCount > 0
			? [
					{
						title: 'Skipped entries',
						icon: <FolderX size={14} aria-hidden="true" />,
						content: `${formatCount(scanResult.skippedCount)} skipped (unreadable)`,
					},
				]
			: []),
		...(scannedLabel && !isScanning
			? [{ title: 'Last scanned', icon: <Clock size={14} aria-hidden="true" />, content: scannedLabel }]
			: []),
		...(scanResult && isScanning
			? [
					{
						title: 'Scan in progress',
						icon: <LoaderCircle size={14} class="spinner" aria-hidden="true" />,
						content: loadingLabel,
					},
				]
			: []),
	];
}

function IncompleteScanWarning({ viewData, onOpenSetting }: { viewData: ViewData; onOpenSetting: () => void }) {
	const { scanResult, isScanning } = viewData;
	if (!scanResult?.incomplete || isScanning) return null;

	return (
		<div class="warning-banner">
			<TriangleAlert size={14} aria-hidden="true" />
			<span>Scan incomplete: {formatIncompleteReason(scanResult.incompleteReason)}</span>
			{isScanLimit(scanResult.incompleteReason) && (
				<button type="button" class="warning-banner-action" onClick={onOpenSetting}>
					Open setting
				</button>
			)}
		</div>
	);
}

// --- Main component ---

export function SizeView({
	viewData,
	progressData,
	isCollapsed,
	onRefreshOrCancelScan,
	onRevealInExplorer,
	onOpenScanLimitSetting,
	onToggleCollapse,
}: Props) {
	const { hasRoot, scanResult, breakdown } = viewData;
	const scannedLabel = useRelativeTime(scanResult?.metadata.endTime);
	const loadingLabel = formatLoadingLabel(progressData);

	const CollapseIcon = isCollapsed ? ChevronRight : ChevronDown;

	const header = (
		<MetricsHeader
			ariaLabel="Project size"
			metricsAriaLabel="Scan summary"
			primary={{
				title: 'Total size',
				icon: <HardDrive size={22} class="tmx-metric-primaryIcon" aria-hidden="true" />,
				value: scanResult ? formatBytes(scanResult.totalBytes) : '—',
			}}
			secondary={buildScanSummary(viewData, scannedLabel, loadingLabel)}
			actions={
				<>
					<InfoTooltip lines={SIZE_TOOLTIP_LINES} />
					{hasRoot && (
						<IconButton
							onClick={onRefreshOrCancelScan}
							title={viewData.isScanning ? 'Cancel scan' : 'Refresh scan'}
							ariaLabel={viewData.isScanning ? 'Cancel scan' : 'Refresh scan'}
						>
							{viewData.isScanning ? <Square size={16} /> : <RefreshCw size={16} />}
						</IconButton>
					)}
					<IconButton
						onClick={onToggleCollapse}
						title={isCollapsed ? 'Expand Size section' : 'Collapse Size section'}
						ariaLabel={isCollapsed ? 'Expand Size section' : 'Collapse Size section'}
						ariaExpanded={!isCollapsed}
					>
						<CollapseIcon size={16} />
					</IconButton>
				</>
			}
		/>
	);

	return (
		<ViewLayout
			viewClass="size-view"
			header={header}
			bodyAriaLabel="Folder breakdown"
			isCollapsed={isCollapsed}
			busyLabel={viewData.isScanning ? 'Scanning project size' : undefined}
		>
			{!hasRoot ? (
				<EmptyState
					variant="panel"
					message="No workspace folder open."
					hint="Open a folder or workspace to get started."
				/>
			) : breakdown ? (
				// During a refresh the last breakdown stays visible and usable until the new one replaces it.
				<div class="tmx-panel-card tmx-panel-fixed">
					<IncompleteScanWarning viewData={viewData} onOpenSetting={onOpenScanLimitSetting} />
					<SizeChart
						breakdown={breakdown}
						totalBytes={scanResult?.totalBytes ?? 0}
						onReveal={onRevealInExplorer}
						isLoading={viewData.isScanning}
					/>
				</div>
			) : viewData.isScanning ? (
				<LoadingState label={loadingLabel} />
			) : (
				<EmptyState variant="panel" message="Project size not scanned yet." hint="Use the refresh button to scan." />
			)}
		</ViewLayout>
	);
}
