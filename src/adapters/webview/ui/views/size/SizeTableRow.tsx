import type { ComponentChildren } from 'preact';
import { TooltipBubble } from '../../components/TooltipBubble';
import { formatBytes, formatRowLabel } from '../../utils';
import { SizeMetric } from './SizeMetric';

type SizeTableRowKind = 'entry' | 'others';

interface SizeTableRowProps {
	kind: SizeTableRowKind;
	icon: ComponentChildren;
	name: string;
	subtitle?: string;
	size: number;
	share?: number; // 0..1
	/** Bubble shown at once on hover, for rows with nothing to click. */
	tooltipLines?: string[];
	title?: string;
	/** When false, renders as static div instead of button. Default: true */
	interactive?: boolean;
	onClick?: () => void;
}

export function SizeTableRow({
	kind,
	icon,
	name,
	subtitle,
	size,
	share,
	tooltipLines = [],
	title,
	interactive = true,
	onClick,
}: SizeTableRowProps) {
	const content = (
		<div class="size-table-grid">
			<div class="size-table-nameCell">
				<div class="size-table-nameTop">
					<span class="size-table-icon" aria-hidden="true">
						{icon}
					</span>
					<span class="size-table-name tmx-path">{name}</span>
				</div>
				{subtitle && <div class="size-table-subtitle">{subtitle}</div>}
			</div>

			<div class="size-table-metricsCell">
				<SizeMetric sizeBytes={size} share={share} />
			</div>
		</div>
	);

	if (!interactive) {
		return (
			<div class={`size-table-row size-table-row--${kind} size-table-row--static`}>
				<TooltipBubble lines={tooltipLines} />
				{content}
			</div>
		);
	}

	return (
		<button
			type="button"
			class={`tmx-row size-table-row size-table-row--${kind}`}
			onClick={onClick}
			aria-label={formatRowLabel(name, formatBytes(size), 'Reveal in Explorer')}
			title={title}
		>
			{content}
		</button>
	);
}
