import * as path from 'node:path';
import {
	SIZE_BREAKDOWN_ROOT_SEGMENT,
	type SizeBreakdownEntry,
	type SizeBreakdownOthers,
	type SizeBreakdownParent,
	type SizeBreakdownResult,
} from '../../contracts/sizeBreakdown';
import type { DirectoryMetricsSnapshot } from '../types';
import { type DirectoryPart, splitDirectory, splitWhereSizeBranches } from './directoryParts';
import { addTotals, buildDirectoryTree, type DirectoryNode } from './directoryTree';
import { BreakdownSelectionPolicy, type ComputeSizeBreakdownOptions } from './options';

export interface ComputeSizeBreakdownInput {
	rootPath: string;
	directoryMetrics: DirectoryMetricsSnapshot;
	options?: ComputeSizeBreakdownOptions;
}

/** Returns the path of `node` relative to `ancestor`, with `/` separators; "." when they are the same. */
function toDisplayPath(ancestor: DirectoryNode, node: DirectoryNode): string {
	return path.relative(ancestor.absolutePath, node.absolutePath).split(path.sep).join('/') || '.';
}

function toEntry(directory: DirectoryNode, { kind, node, totals }: DirectoryPart): SizeBreakdownEntry {
	return { ...totals, kind, path: toDisplayPath(directory, node), absolutePath: node.absolutePath };
}

function toOthers(parts: DirectoryPart[]): SizeBreakdownOthers {
	const others: SizeBreakdownOthers = { kind: 'others', bytes: 0, fileCount: 0, maxFileBytes: 0, folders: 0 };
	for (const { kind, totals } of parts) {
		addTotals(others, totals);
		if (kind === 'folder') others.folders++;
	}
	return others;
}

function explainDirectory(directory: DirectoryNode, policy: BreakdownSelectionPolicy): SizeBreakdownParent['entries'] {
	const parts = splitWhereSizeBranches(directory, policy.coverageTarget);
	const { selected, rest } = policy.selectLargest(parts, { stopAtCoverage: true });
	const entries: SizeBreakdownParent['entries'] = selected.map((part) => toEntry(directory, part));
	if (rest.length > 0) entries.push(toOthers(rest));
	return entries;
}

function toParent({ kind, node, totals }: DirectoryPart, policy: BreakdownSelectionPolicy): SizeBreakdownParent {
	const isFolder = kind === 'folder';
	return {
		...totals,
		kind: 'parent',
		path: isFolder ? path.basename(node.absolutePath) : SIZE_BREAKDOWN_ROOT_SEGMENT,
		absolutePath: node.absolutePath,
		entries: isFolder ? explainDirectory(node, policy) : [],
	};
}

/**
 * Computes the guided size breakdown model used by the metrics webview:
 * the heaviest top-level folders, each explained by the few subfolders that make up most of its size.
 * Files directly under the root appear as a parent of their own only when they are as relevant as a folder.
 * @param input - Breakdown input built from scan internals.
 * @returns Size breakdown result.
 */
export function computeSizeBreakdown(input: ComputeSizeBreakdownInput): SizeBreakdownResult {
	const { rootPath, directoryMetrics, options } = input;
	const policy = BreakdownSelectionPolicy.fromRaw(options);
	const root = buildDirectoryTree(rootPath, directoryMetrics);
	const { selected, rest } = policy.selectLargest(splitDirectory(root), { stopAtCoverage: false });
	const { folders: count, bytes } = toOthers(rest.filter(({ kind }) => kind === 'folder'));

	return {
		rootPath,
		parents: selected.map((part) => toParent(part, policy)),
		...(count > 0 && { hiddenParents: { count, bytes } }),
	};
}
