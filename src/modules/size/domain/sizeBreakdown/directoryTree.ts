import * as path from 'node:path';
import { CanonicalPath } from '../../../../shared/pathing/canonicalPath';
import type { DirectoryMetrics, DirectoryMetricsSnapshot } from '../types';

export interface DirectoryNode {
	absolutePath: string;
	parent: DirectoryNode | undefined;
	children: DirectoryNode[];
	/** Files directly inside this directory, when it has any. */
	files: DirectoryMetrics | undefined;
	/** Every file in the subtree, `files` included. */
	total: DirectoryMetrics;
}

function createNode(absolutePath: string, parent: DirectoryNode | undefined): DirectoryNode {
	return {
		absolutePath,
		parent,
		children: [],
		files: undefined,
		total: { bytes: 0, fileCount: 0, maxFileBytes: 0 },
	};
}

/** Adds totals in place: trees are rebuilt on every computation, so nothing else holds `target`. */
export function addTotals(target: DirectoryMetrics, added: DirectoryMetrics): void {
	target.bytes += added.bytes;
	target.fileCount += added.fileCount;
	if (added.maxFileBytes > target.maxFileBytes) {
		target.maxFileBytes = added.maxFileBytes;
		target.maxFileName = added.maxFileName;
	}
}

/**
 * Rebuilds the directory tree from the flat scan metrics and sums every subtree.
 * Each directory is visited a constant number of times, so cost grows with their number, not with depth.
 * @param rootPath - Scan root.
 * @param directoryMetrics - Direct metrics by absolute directory path.
 * @returns Root node.
 */
export function buildDirectoryTree(rootPath: string, directoryMetrics: DirectoryMetricsSnapshot): DirectoryNode {
	const canonicalRoot = CanonicalPath.from(rootPath);
	const root = createNode(rootPath, undefined);
	const byPath = new Map<string, DirectoryNode>();
	// Parents always precede their children here: the sums below rely on it.
	const ordered: DirectoryNode[] = [root];

	const nodeFor = (directoryPath: string): DirectoryNode | undefined => {
		const known = byPath.get(directoryPath);
		if (known) return known;

		let node: DirectoryNode;
		if (directoryPath.length <= canonicalRoot.raw.length) {
			// The scan may have used a different casing of the same root on Windows.
			if (!CanonicalPath.from(directoryPath).equals(canonicalRoot)) return undefined;
			node = root;
		} else {
			const parent = nodeFor(path.dirname(directoryPath));
			if (!parent) return undefined;
			node = createNode(directoryPath, parent);
			parent.children.push(node);
			ordered.push(node);
		}
		byPath.set(directoryPath, node);
		return node;
	};

	for (const directoryPath in directoryMetrics) {
		const metrics = directoryMetrics[directoryPath];
		if (metrics.bytes <= 0) continue;
		const node = nodeFor(directoryPath);
		if (!node) continue;
		node.files = metrics;
		addTotals(node.total, metrics);
	}

	for (let i = ordered.length - 1; i > 0; i--) {
		const { parent, total } = ordered[i];
		if (parent) addTotals(parent.total, total);
	}
	return root;
}
