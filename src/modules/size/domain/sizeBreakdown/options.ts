import {
	type BoundedRatio,
	type PositiveInt,
	toBoundedRatio,
	toPositiveInt,
} from '../../../../shared/numericValueObjects';

export class BreakdownSelectionPolicy {
	constructor(
		readonly coverageTarget: BoundedRatio,
		readonly minItemPercent: BoundedRatio,
		readonly maxItems: PositiveInt,
	) {}

	/**
	 * Creates a `BreakdownSelectionPolicy` from raw option values, applying defaults where omitted.
	 * @param options - Raw breakdown options (all fields optional).
	 */
	static fromRaw(options: ComputeSizeBreakdownOptions | undefined): BreakdownSelectionPolicy {
		const coverageTarget = toBoundedRatio(options?.coverageTarget, 0.8);
		const minItemPercent = toBoundedRatio(options?.minItemPercent, 0.03);
		const maxItems = toPositiveInt(options?.maxItems, deriveDefaultMaxItems(minItemPercent));

		return new BreakdownSelectionPolicy(coverageTarget, minItemPercent, maxItems);
	}

	/**
	 * Selects the largest items, stopping at `maxItems` or at the first one below the minimum share.
	 * The largest item is always selected.
	 * @param items - Disjoint items; shares are relative to their sum.
	 * @param options.stopAtCoverage - Also stop once the selection covers `coverageTarget` of the sum.
	 * @returns Selected items and the remaining ones, both largest first.
	 */
	selectLargest<T extends { totals: { bytes: number } }>(
		items: readonly T[],
		{ stopAtCoverage }: { stopAtCoverage: boolean },
	): { selected: T[]; rest: T[] } {
		const sorted = [...items].sort((a, b) => b.totals.bytes - a.totals.bytes);
		const totalBytes = sorted.reduce((sum, { totals }) => sum + totals.bytes, 0);
		let count = 0;
		let selectedBytes = 0;
		for (const { totals } of sorted) {
			if (count >= this.maxItems) break;
			if (count > 0 && totals.bytes < totalBytes * this.minItemPercent) break;
			if (stopAtCoverage && count > 0 && selectedBytes >= totalBytes * this.coverageTarget) break;
			count++;
			selectedBytes += totals.bytes;
		}
		return { selected: sorted.slice(0, count), rest: sorted.slice(count) };
	}
}

export interface ComputeSizeBreakdownOptions {
	coverageTarget?: number;
	minItemPercent?: number;
	maxItems?: number;
}

function deriveDefaultMaxItems(minItemPercent: BoundedRatio): number {
	if (minItemPercent <= 0) return 50;
	return Math.max(1, Math.floor(1 / minItemPercent));
}
