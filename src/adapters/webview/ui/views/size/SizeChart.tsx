import { Ellipsis, Files, Folder } from 'lucide-preact';
import { SIZE_BREAKDOWN_ROOT_SEGMENT } from '../../../protocol';
import { EmptyState } from '../../components/EmptyState';
import type { SizeBreakdownEntry, SizeBreakdownOthers, SizeBreakdownParent, SizeBreakdownResult } from '../../types';
import { formatBytes, formatCount } from '../../utils';
import { SizeGroupHeader } from './SizeGroupHeader';
import { buildSizeMetricTooltipLines } from './SizeMetric';
import { SizeTableRow } from './SizeTableRow';
import { formatBreakdownEntryName, formatBreakdownParentPath, formatOthersName } from './sizeFormatters';

interface Props {
	breakdown: SizeBreakdownResult;
	totalBytes: number;
	onReveal: (path: string) => void;
	isLoading?: boolean;
}

// --- Sub-components ---

function buildEntryDetails(entry: SizeBreakdownEntry): string[] {
	const details = [`${formatCount(entry.fileCount)} ${entry.fileCount === 1 ? 'file' : 'files'}`];
	if (entry.fileCount > 0) details.push(`avg ${formatBytes(Math.round(entry.bytes / entry.fileCount))}`);
	if (entry.maxFileName) details.push(`${entry.maxFileName} ${formatBytes(entry.maxFileBytes)}`);
	return details;
}

function EntryRow({
	entry,
	parentBytes,
	onReveal,
}: {
	entry: SizeBreakdownEntry;
	parentBytes: number;
	onReveal: (path: string) => void;
}) {
	const name = formatBreakdownEntryName(entry);
	const details = buildEntryDetails(entry);
	return (
		<SizeTableRow
			kind="entry"
			icon={entry.kind === 'folder' ? <Folder size={16} /> : <Files size={16} />}
			name={name}
			subtitle={details.join(' · ')}
			size={entry.bytes}
			share={parentBytes > 0 ? entry.bytes / parentBytes : 0}
			// The row truncates long paths and file names. A native title shows them whole after a delay,
			// without covering the next row while moving down the list.
			title={[name, ...details].join('\n')}
			onClick={() => onReveal(entry.absolutePath)}
		/>
	);
}

function OthersRow({ others, parentBytes }: { others: SizeBreakdownOthers; parentBytes: number }) {
	const share = parentBytes > 0 ? others.bytes / parentBytes : 0;
	return (
		<div class="size-table-footer">
			<SizeTableRow
				kind="others"
				icon={<Ellipsis size={16} />}
				name={formatOthersName(others)}
				size={others.bytes}
				share={share}
				tooltipLines={[
					'Aggregated remainder',
					...buildSizeMetricTooltipLines({ ...others, sizeBytes: others.bytes, share, variant: 'parent' }),
				]}
				interactive={false}
			/>
		</div>
	);
}

function ParentCard({
	parent,
	shareOfTotal,
	onReveal,
}: {
	parent: SizeBreakdownParent;
	shareOfTotal: number;
	onReveal: (path: string) => void;
}) {
	const parentDisplayPath = formatBreakdownParentPath(parent.path);
	const isFolder = parent.path !== SIZE_BREAKDOWN_ROOT_SEGMENT;

	return (
		<div class="size-table-card">
			<SizeGroupHeader
				icon={isFolder ? <Folder size={16} /> : <Files size={16} />}
				name={parentDisplayPath}
				size={parent.bytes}
				fileCount={parent.fileCount}
				maxFileBytes={parent.maxFileBytes}
				maxFileName={parent.maxFileName}
				shareOfTotal={shareOfTotal}
				onClick={() => onReveal(parent.absolutePath)}
			/>
			{parent.entries.length > 0 && (
				<div class="size-table-body" role="group" aria-label={`${parentDisplayPath} breakdown`}>
					{parent.entries.map((entry) =>
						entry.kind === 'others' ? (
							<OthersRow key={entry.kind} others={entry} parentBytes={parent.bytes} />
						) : (
							<EntryRow
								key={`${entry.kind}:${entry.absolutePath}`}
								entry={entry}
								parentBytes={parent.bytes}
								onReveal={onReveal}
							/>
						),
					)}
				</div>
			)}
		</div>
	);
}

// --- Main component ---

export function SizeChart({ breakdown, totalBytes, onReveal, isLoading }: Props) {
	const parents = breakdown.parents;
	const computedTotalBytes = totalBytes > 0 ? totalBytes : parents.reduce((sum, p) => sum + p.bytes, 0);

	if (parents.length === 0) {
		return (
			<div class="size-chart empty">{!isLoading && <EmptyState variant="inline" message="No data available." />}</div>
		);
	}

	return (
		<div class="size-chart">
			{parents.map((parent) => (
				<ParentCard
					key={parent.absolutePath}
					parent={parent}
					shareOfTotal={computedTotalBytes > 0 ? parent.bytes / computedTotalBytes : 0}
					onReveal={onReveal}
				/>
			))}
			{breakdown.hiddenParents && (
				<div class="size-chart-hidden-note">
					+{breakdown.hiddenParents.count} small {breakdown.hiddenParents.count === 1 ? 'directory' : 'directories'} not
					shown · {formatBytes(breakdown.hiddenParents.bytes)} total
				</div>
			)}
		</div>
	);
}
