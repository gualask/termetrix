import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { RowButton } from '../../components/RowButton';
import { TooltipBubble } from '../../components/TooltipBubble';
import { formatBytes, formatRowLabel } from '../../utils';
import { buildSizeMetricTooltipLines, SizeMetric } from './SizeMetric';

interface SizeGroupHeaderProps {
	icon: ComponentChildren;
	name: string;
	size: number;
	fileCount: number;
	maxFileBytes: number;
	maxFileName?: string;
	shareOfTotal: number; // 0..1
	onClick: () => void;
}

export function SizeGroupHeader({
	icon,
	name,
	size,
	fileCount,
	maxFileBytes,
	maxFileName,
	shareOfTotal,
	onClick,
}: SizeGroupHeaderProps) {
	const tooltipId = useId();
	const tooltipLines = buildSizeMetricTooltipLines({
		sizeBytes: size,
		share: shareOfTotal,
		variant: 'total',
		fileCount,
		maxFileBytes,
		maxFileName,
	});

	return (
		<RowButton
			class="size-groupHeader"
			onClick={onClick}
			ariaLabel={formatRowLabel(name, formatBytes(size), 'Reveal in Explorer')}
			describedBy={tooltipId}
		>
			<TooltipBubble id={tooltipId} lines={tooltipLines} />
			<div class="size-groupHeaderGrid">
				<div class="size-groupHeaderName">
					<span class="size-groupHeaderIcon" aria-hidden="true">
						{icon}
					</span>
					<span class="size-groupHeaderText tmx-path">{name}</span>
				</div>

				<div class="size-groupHeaderMetrics">
					<SizeMetric sizeBytes={size} share={shareOfTotal} />
				</div>
			</div>
		</RowButton>
	);
}
