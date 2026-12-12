import { formatBytes, formatCount } from '../../utils';
import { validateShare } from './sizeFormatters';

type SizeMetricVariant = 'total' | 'parent';

interface SizeMetricInfo {
	sizeBytes: number;
	share?: number; // 0..1
	variant: SizeMetricVariant;
	fileCount?: number;
	maxFileBytes?: number;
	maxFileName?: string;
}

interface SizeMetricProps {
	sizeBytes: number;
	share?: number; // 0..1
}

function formatPercent(value: number): string {
	if (!Number.isFinite(value)) return '—';
	const pct = value * 100;
	if (pct < 0.1 && pct > 0) return '<0.1%';
	return `${pct.toFixed(pct < 10 ? 1 : 0)}%`;
}

export function buildSizeMetricTooltipLines(props: SizeMetricInfo): string[] {
	const { sizeBytes, share, variant, fileCount, maxFileBytes, maxFileName } = props;

	const lines: string[] = [];

	const { showShare, clampedShare } = validateShare(share);

	const showStats = typeof fileCount === 'number' && typeof maxFileBytes === 'number';
	const avgBytes = showStats && fileCount > 0 ? sizeBytes / fileCount : 0;
	const maxText = showStats && maxFileBytes! > 0 ? formatBytes(maxFileBytes!) : '—';

	if (showShare) {
		const label = variant === 'total' ? 'Share of total' : 'Share of parent';
		lines.push(`${label}: ${formatPercent(clampedShare)}`);
	}

	if (showStats) {
		lines.push(`Files: ${formatCount(fileCount!)}`);
		lines.push(`Avg: ${formatBytes(avgBytes)}`);
		lines.push(maxFileName ? `Max: ${maxText} (${maxFileName})` : `Max: ${maxText}`);
	}

	return lines;
}

export function SizeMetric({ sizeBytes, share }: SizeMetricProps) {
	const { showShare, clampedShare } = validateShare(share);

	return (
		<div class="tmx-sizeMetric">
			<div class="tmx-sizeMetricValue">{formatBytes(sizeBytes)}</div>
			{showShare && (
				<div class="tmx-sizeMetricBar" aria-hidden="true">
					<div class="tmx-sizeMetricFill" style={{ transform: `scaleX(${clampedShare})` }} />
				</div>
			)}
		</div>
	);
}
