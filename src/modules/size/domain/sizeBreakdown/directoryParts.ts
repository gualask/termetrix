import type { DirectoryMetrics } from '../types';
import type { DirectoryNode } from './directoryTree';

/** One of the disjoint parts a directory splits into: a whole subfolder, or its loose files. */
export interface DirectoryPart {
	kind: 'folder' | 'files';
	node: DirectoryNode;
	totals: DirectoryMetrics;
}

/** Splits a directory one level down. */
export function splitDirectory(node: DirectoryNode): DirectoryPart[] {
	const parts = node.children.map((child): DirectoryPart => ({ kind: 'folder', node: child, totals: child.total }));
	if (node.files) parts.push({ kind: 'files', node, totals: node.files });
	return parts;
}

/**
 * Splits a directory where its size actually branches out.
 * A single subfolder holding most of the bytes explains nothing (`node_modules/.pnpm`, `target/debug`),
 * so it is replaced by its own parts for as long as that happens. The parts stay disjoint and complete.
 * @param directory - Directory to explain.
 * @param dominantShare - Share of the directory's bytes above which a subfolder is opened.
 * @returns Parts whose bytes add up to the directory's; empty when there is nothing to split.
 */
export function splitWhereSizeBranches(directory: DirectoryNode, dominantShare: number): DirectoryPart[] {
	if (directory.children.length === 0) return [];

	const dominantBytes = directory.total.bytes * dominantShare;
	const settled: DirectoryPart[] = [];
	let open = directory;
	for (;;) {
		const parts = splitDirectory(open);
		// A folder whose own files are already the bulk is the answer: opening it would add no detail.
		const dominant = parts.find(
			({ kind, node }) =>
				kind === 'folder' && node.total.bytes >= dominantBytes && (node.files?.bytes ?? 0) < dominantBytes,
		);
		for (const part of parts) if (part !== dominant) settled.push(part);
		if (!dominant) return settled;
		open = dominant.node;
	}
}
