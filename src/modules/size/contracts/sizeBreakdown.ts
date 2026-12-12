/**
 * Segment marker used to represent the project root in breakdown models.
 * Shared sentinel across core + UI to avoid "magic string" drift.
 */
export const SIZE_BREAKDOWN_ROOT_SEGMENT = '.' as const;

interface SizeBreakdownTotals {
	bytes: number;
	fileCount: number;
	maxFileBytes: number;
	/** Basename of the largest file, if known */
	maxFileName?: string;
}

export interface SizeBreakdownEntry extends SizeBreakdownTotals {
	/** `folder` counts the whole subtree; `files` counts only the files directly inside the folder. */
	kind: 'folder' | 'files';
	/** Folder path relative to the top-level parent, with `/` separators; "." is the parent itself. */
	path: string;
	absolutePath: string;
}

/** What is left of the parent once the listed entries are taken out. */
export interface SizeBreakdownOthers extends SizeBreakdownTotals {
	kind: 'others';
	/** Number of unlisted folders; 0 when only loose files are left. */
	folders: number;
}

export interface SizeBreakdownParent extends SizeBreakdownTotals {
	kind: 'parent';
	/** Top-level directory name, or "." for the files directly under the project root. */
	path: string;
	absolutePath: string;
	/** Disjoint parts of the parent: together their bytes add up to the parent's. */
	entries: Array<SizeBreakdownEntry | SizeBreakdownOthers>;
}

export interface SizeBreakdownResult {
	rootPath: string;
	parents: SizeBreakdownParent[];
	/** Top-level directories not shown because they fell below the selection threshold */
	hiddenParents?: { count: number; bytes: number };
}
