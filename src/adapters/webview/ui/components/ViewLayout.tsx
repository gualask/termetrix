import type { ComponentChildren } from 'preact';

interface Props {
	viewClass: string;
	header: ComponentChildren;
	bodyAriaLabel: string;
	isCollapsed: boolean;
	scrollable?: boolean;
	/** Set while a scan runs: shows a progress line and announces the scan once. */
	busyLabel?: string;
	children: ComponentChildren;
}

export function ViewLayout({ viewClass, header, bodyAriaLabel, isCollapsed, scrollable, busyLabel, children }: Props) {
	return (
		<div class={`tmx-section ${viewClass}`}>
			{header}
			{busyLabel && <div class="tmx-progress" aria-hidden="true" />}
			{/* Always mounted: screen readers only announce changes to a live region that already exists. */}
			<span class="tmx-visually-hidden" role="status">
				{busyLabel}
			</span>
			{!isCollapsed && (
				<div
					class={`tmx-section-body${scrollable ? ' tmx-section-body--scroll' : ''}`}
					role="group"
					aria-label={bodyAriaLabel}
				>
					{children}
				</div>
			)}
		</div>
	);
}
