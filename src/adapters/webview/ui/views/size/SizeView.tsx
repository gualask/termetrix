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
import { EmptyState } from '../../components/EmptyState';
import { IconButton } from '../../components/IconButton';
import { InfoTooltip } from '../../components/InfoTooltip';
import { LoadingState } from '../../components/LoadingState';
import { MetricsHeader } from '../../components/MetricsHeader';
import { ViewLayout } from '../../components/ViewLayout';
import { useRelativeTime } from '../../hooks/useRelativeTime';
import type { ProgressData, SizeBreakdownResult, ViewData } from '../../types';
import { formatBytes, formatCount, formatIncompleteReason } from '../../utils';
import { SizeChart } from './SizeChart';
import { formatLoadingLabel, formatScanSummaryValue } from './sizeFormatters';

const SIZE_TOOLTIP_LINES = ['Top folders by disk usage', 'Only the heaviest are listed'];

interface Props {
	viewData: ViewData;
	breakdown: SizeBreakdownResult | null;
	progressData: ProgressData | null;
	isCollapsed: boolean;
	onRefreshOrCancelScan: () => void;
	onRevealInExplorer: (path: string) => void;
	onToggleCollapse: () => void;
}

export function SizeView({
	viewData,
	breakdown,
	progressData,
	isCollapsed,
	onRefreshOrCancelScan,
	onRevealInExplorer,
	onToggleCollapse,
}: Props) {
	const scanResult = viewData.scanResult;
	const { hasRoot } = viewData;
	const showIncompleteWarning = Boolean(scanResult?.incomplete && !viewData.isScanning);
	const scannedLabel = useRelativeTime(scanResult?.metadata.endTime);
	const loadingLabel = formatLoadingLabel(viewData.isScanning, progressData);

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
			secondary={[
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
				...(scannedLabel && !viewData.isScanning
					? [{ title: 'Last scanned', icon: <Clock size={14} aria-hidden="true" />, content: scannedLabel }]
					: []),
				...(scanResult && viewData.isScanning
					? [
							{
								title: 'Scan in progress',
								icon: <LoaderCircle size={14} class="spinner" aria-hidden="true" />,
								content: loadingLabel,
							},
						]
					: []),
			]}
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
					{showIncompleteWarning && (
						<div class="warning-banner">
							<TriangleAlert size={14} aria-hidden="true" />
							<span>Scan incomplete: {formatIncompleteReason(scanResult?.incompleteReason)}</span>
						</div>
					)}
					<SizeChart
						breakdown={breakdown}
						totalBytes={scanResult?.totalBytes ?? 0}
						onReveal={onRevealInExplorer}
						isLoading={viewData.isScanning}
					/>
				</div>
			) : !scanResult && !viewData.isScanning ? (
				<EmptyState variant="panel" message="Project size not scanned yet." hint="Use the refresh button to scan." />
			) : (
				<LoadingState label={loadingLabel} />
			)}
		</ViewLayout>
	);
}
