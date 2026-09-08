import * as path from 'node:path';
import {
	SIZE_BREAKDOWN_ROOT_SEGMENT,
	type SizeBreakdownLeafDirectory,
	type SizeBreakdownOthers,
	type SizeBreakdownParent,
	type SizeBreakdownResult,
} from '../../../../shared/contracts/sizeBreakdown';
import { CanonicalPath } from '../../../shared/pathing/canonicalPath';
import type { DirectoryMetricsSnapshot } from '../../types';
import type { DirectoryAggregate } from './directoryAggregate';
import { selectLeafDirectories } from './leafSelection';
import { BreakdownSelectionPolicy, type ComputeSizeBreakdownOptions } from './options';
import { computeCandidatesByTopLevel, computeTopLevelTotals } from './topLevel';
import type { CandidateDirectory } from './types';

export interface ComputeSizeBreakdownInput {
	rootPath: string;
	directoryMetrics: DirectoryMetricsSnapshot;
	options?: ComputeSizeBreakdownOptions;
}

/**
 * Builds the "Others" row for a parent segment, summarizing what was not selected.
 * @param params - Input values.
 * @returns "Others" entry, or undefined when there is nothing to summarize.
 */
function computeOthersRow(params: {
	parentTotals: DirectoryAggregate;
	selectedTotals: DirectoryAggregate;
	leafEntries: CandidateDirectory[];
	selectedLeafDirSet: Set<string>;
}): SizeBreakdownOthers | undefined {
	const { parentTotals, selectedTotals, leafEntries, selectedLeafDirSet } = params;

	// "Others" is relative to this top-level segment (not the full project).
	const othersTotals = parentTotals.subtractSaturating(selectedTotals);
	const othersLeafDirs = Math.max(0, leafEntries.length - selectedLeafDirSet.size);

	if (othersTotals.isEmpty() && othersLeafDirs <= 0) return undefined;

	let othersMaxFileBytes = 0;
	// Compute max file bytes among non-selected candidates to reduce "what's inside?" doubt.
	for (const candidate of leafEntries) {
		if (selectedLeafDirSet.has(candidate.absolutePath)) continue;
		if (candidate.totals.maxFileBytes > othersMaxFileBytes) othersMaxFileBytes = candidate.totals.maxFileBytes;
	}

	return {
		kind: 'others',
		bytes: othersTotals.bytes,
		fileCount: othersTotals.fileCount,
		maxFileBytes: othersMaxFileBytes,
		leafDirs: othersLeafDirs,
	};
}

/**
 * Constructs a parent segment entry and its children (selected leaf dirs + optional others row).
 * Returns `undefined` when the segment has no meaningful data.
 * @param params - Input values.
 * @returns Parent entry, or undefined when the segment has no data.
 */
function buildParentForSegment(params: {
	rootPath: string;
	seg: string;
	totals: DirectoryAggregate;
	leafEntries: CandidateDirectory[];
	directoryMetrics: DirectoryMetricsSnapshot;
	policy: BreakdownSelectionPolicy;
}): SizeBreakdownParent | undefined {
	const { rootPath, seg, totals, leafEntries, directoryMetrics, policy } = params;

	const { bytes, fileCount, maxFileBytes } = totals;
	if (bytes <= 0 && fileCount <= 0) return undefined;

	const absolutePath = seg === SIZE_BREAKDOWN_ROOT_SEGMENT ? rootPath : path.join(rootPath, seg);

	// Edge case: when the only candidate leaf directory is the segment root itself, suppress the
	// redundant "." child row — there is nothing more specific to drill into.
	if (leafEntries.length === 1 && leafEntries[0].absolutePath === absolutePath) {
		return {
			kind: 'parent',
			path: seg,
			absolutePath,
			bytes,
			fileCount,
			maxFileBytes,
			entries: [],
		};
	}

	const { selected, selectedTotals, selectedLeafDirSet } = selectLeafDirectories({
		parentAbsolutePath: absolutePath,
		parentBytes: bytes,
		leafEntries,
		selectionPolicy: policy,
		directoryMetrics,
	});

	const entries: Array<SizeBreakdownLeafDirectory | SizeBreakdownOthers> = [...selected];
	const others = computeOthersRow({
		parentTotals: totals,
		selectedTotals,
		leafEntries,
		selectedLeafDirSet,
	});
	if (others) entries.push(others);

	return {
		kind: 'parent',
		path: seg,
		absolutePath,
		bytes,
		fileCount,
		maxFileBytes,
		entries,
	};
}

/** Selects visible folders from totals and summarizes the folders excluded by the policy. */
function selectParentSegments(
	totalsBySeg: ReadonlyMap<string, DirectoryAggregate>,
	policy: BreakdownSelectionPolicy,
): {
	shown: Array<[segment: string, totals: DirectoryAggregate]>;
	hiddenParents?: SizeBreakdownResult['hiddenParents'];
} {
	// Root-level files count toward the scan total, but not the folder breakdown.
	const segments = [...totalsBySeg].filter(
		([seg, totals]) => seg !== SIZE_BREAKDOWN_ROOT_SEGMENT && !(totals.bytes <= 0 && totals.fileCount <= 0),
	);
	segments.sort((a, b) => b[1].bytes - a[1].bytes);

	const totalParentBytes = segments.reduce((sum, [, totals]) => sum + totals.bytes, 0);
	const firstHiddenIndex = segments.findIndex(([, totals], selectedCount) =>
		policy.shouldStopBeforeSelecting({ selectedCount, candidateBytes: totals.bytes, parentBytes: totalParentBytes }),
	);
	if (firstHiddenIndex === -1) return { shown: segments };

	return {
		shown: segments.slice(0, firstHiddenIndex),
		hiddenParents: {
			count: segments.length - firstHiddenIndex,
			bytes: segments.slice(firstHiddenIndex).reduce((sum, [, totals]) => sum + totals.bytes, 0),
		},
	};
}

/**
 * Computes the guided size breakdown model used by the metrics webview:
 * a list of top-level segments, each showing a short list of the largest directories,
 * plus an "Others" summary to keep the tree shallow.
 * @param input - Breakdown input built from scan internals.
 * @returns Size breakdown result.
 */
export function computeSizeBreakdown(input: ComputeSizeBreakdownInput): SizeBreakdownResult {
	const { rootPath, directoryMetrics, options } = input;
	const policy = BreakdownSelectionPolicy.fromRaw(options);
	const root = CanonicalPath.from(rootPath);
	const { shown, hiddenParents } = selectParentSegments(computeTopLevelTotals(root, directoryMetrics), policy);
	const shownSegments = new Set(shown.map(([seg]) => seg));
	const candidatesBySeg = computeCandidatesByTopLevel(root, directoryMetrics, shownSegments);
	const parents: SizeBreakdownParent[] = [];
	for (const [seg, totals] of shown) {
		// Candidates are direct-bytes directories under this top-level segment.
		const leafEntries = candidatesBySeg.get(seg) ?? [];
		const parent = buildParentForSegment({
			rootPath,
			seg,
			totals,
			leafEntries,
			directoryMetrics,
			policy,
		});
		if (parent) parents.push(parent);
	}

	return { rootPath, parents, ...(hiddenParents && { hiddenParents }) };
}
