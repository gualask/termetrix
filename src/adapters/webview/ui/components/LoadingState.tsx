import { LoaderCircle } from 'lucide-preact';

interface Props {
	label: string;
}

/** Fills a section that has nothing to show yet. Once there is data, scans keep it visible instead. */
export function LoadingState({ label }: Props) {
	return (
		<div class="tmx-loading">
			<LoaderCircle size={28} class="spinner" aria-hidden="true" />
			<span>{label}</span>
		</div>
	);
}
