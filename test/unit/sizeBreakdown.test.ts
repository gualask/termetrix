import assert from 'node:assert/strict';
import * as path from 'node:path';
import test from 'node:test';
import { formatRowLabel } from '../../src/adapters/webview/ui/utils';
import {
	formatBreakdownEntryName,
	formatBreakdownParentPath,
	formatLoadingLabel,
	formatOthersName,
	formatScanSummaryValue,
} from '../../src/adapters/webview/ui/views/size/sizeFormatters';
import { SIZE_BREAKDOWN_ROOT_SEGMENT } from '../../src/modules/size/contracts/sizeBreakdown';
import { computeSizeBreakdown } from '../../src/modules/size/domain/sizeBreakdown/computeSizeBreakdown';
import { BreakdownSelectionPolicy } from '../../src/modules/size/domain/sizeBreakdown/options';

test('sizeBreakdown: groups by top-level segment and sorts parents by bytes', () => {
	const rootPath = path.resolve('repo-root');

	const srcRoot = path.join(rootPath, 'src');
	const srcComponents = path.join(srcRoot, 'components');
	const srcGenerated = path.join(srcRoot, 'generated');
	const docsRoot = path.join(rootPath, 'docs');

	const directoryMetrics = {
		[srcRoot]: { bytes: 100, fileCount: 10, maxFileBytes: 5, maxFileName: 'main.ts' },
		[srcComponents]: { bytes: 50, fileCount: 4, maxFileBytes: 20, maxFileName: 'App.tsx' },
		[srcGenerated]: { bytes: 25, fileCount: 6, maxFileBytes: 30, maxFileName: 'api.ts' },
		[docsRoot]: { bytes: 200, fileCount: 3, maxFileBytes: 100 },
	};

	const result = computeSizeBreakdown({
		rootPath,
		directoryMetrics,
		options: {
			coverageTarget: 0.5,
			minItemPercent: 0,
			maxItems: 10,
		},
	});

	assert.equal(result.rootPath, rootPath);
	assert.equal(result.parents[0]?.path, 'docs');
	assert.equal(result.parents[1]?.path, 'src');

	const srcParent = result.parents.find((p) => p.path === 'src');
	assert.ok(srcParent);
	assert.equal(srcParent.bytes, 175);
	assert.equal(srcParent.fileCount, 20);
	assert.equal(srcParent.maxFileBytes, 30);

	// The loose files of `src` alone reach the coverage target.
	assert.deepEqual(srcParent.entries, [
		{
			kind: 'files',
			path: '.',
			absolutePath: srcRoot,
			bytes: 100,
			fileCount: 10,
			maxFileBytes: 5,
			maxFileName: 'main.ts',
		},
		{ kind: 'others', bytes: 75, fileCount: 10, maxFileBytes: 30, maxFileName: 'api.ts', folders: 2 },
	]);

	// Edge case: a folder without subfolders needs no row repeating its own total.
	const docsParent = result.parents.find((p) => p.path === 'docs');
	assert.ok(docsParent);
	assert.equal(docsParent.entries.length, 0);
	assert.equal(
		result.parents.some((p) => p.path === '.'),
		false,
	);
});

test('sizeBreakdown: filters out top-level segments below minItemPercent, always keeps the largest', () => {
	const rootPath = path.resolve('repo-root');

	const directoryMetrics = {
		[path.join(rootPath, 'src')]: { bytes: 900, fileCount: 10, maxFileBytes: 100 },
		[path.join(rootPath, 'node_modules')]: { bytes: 8000, fileCount: 100, maxFileBytes: 500 },
		[path.join(rootPath, '.github')]: { bytes: 50, fileCount: 2, maxFileBytes: 10 },
		[path.join(rootPath, 'scripts')]: { bytes: 50, fileCount: 3, maxFileBytes: 8 },
	};

	// Total = 9000. minItemPercent=0.05 → minBytes = 450.
	// node_modules (8000) and src (900) pass; .github (50) and scripts (50) do not.
	const result = computeSizeBreakdown({
		rootPath,
		directoryMetrics,
		options: { minItemPercent: 0.05, maxItems: 20 },
	});

	const paths = result.parents.map((p) => p.path);
	assert.ok(paths.includes('node_modules'));
	assert.ok(paths.includes('src'));
	assert.equal(paths.includes('.github'), false);
	assert.equal(paths.includes('scripts'), false);

	assert.ok(result.hiddenParents, 'hiddenParents should be set');
	assert.equal(result.hiddenParents.count, 2);
	assert.equal(result.hiddenParents.bytes, 100); // .github (50) + scripts (50)
});

test('sizeBreakdown: root files are listed only when as relevant as a folder', () => {
	const rootPath = path.resolve('repo-root');
	const breakdownWithRootFile = (bytes: number) =>
		computeSizeBreakdown({
			rootPath,
			directoryMetrics: {
				[rootPath]: { bytes, fileCount: 1, maxFileBytes: bytes, maxFileName: 'dump.sql' },
				[path.join(rootPath, 'src')]: { bytes: 1000, fileCount: 10, maxFileBytes: 40 },
			},
		});

	const negligible = breakdownWithRootFile(10);
	assert.deepEqual(
		negligible.parents.map((p) => p.path),
		['src'],
	);
	assert.equal(negligible.hiddenParents, undefined, 'hiddenParents counts folders only');

	assert.deepEqual(breakdownWithRootFile(5000).parents[0], {
		kind: 'parent',
		path: SIZE_BREAKDOWN_ROOT_SEGMENT,
		absolutePath: rootPath,
		bytes: 5000,
		fileCount: 1,
		maxFileBytes: 5000,
		maxFileName: 'dump.sql',
		entries: [],
	});
});

test('sizeBreakdown: entries count whole subtrees, however scattered their files are', () => {
	const rootPath = path.resolve('repo-root');
	const target = path.join(rootPath, 'target');
	const directoryMetrics = {
		[path.join(target, 'cache')]: { bytes: 400, fileCount: 1, maxFileBytes: 400, maxFileName: 'cache.bin' },
	};
	for (let i = 0; i < 60; i++) {
		const output = path.join(target, 'build', `crate-${i}`, 'out');
		Object.assign(directoryMetrics, {
			[output]: { bytes: 10 + i / 100, fileCount: 2, maxFileBytes: 5 + i, maxFileName: `${i}.rlib` },
		});
	}

	const [parent] = computeSizeBreakdown({ rootPath, directoryMetrics }).parents;
	assert.deepEqual(
		parent.entries.map((e) => (e.kind === 'others' ? e.kind : e.path)),
		['build', 'cache'],
	);
	const [build] = parent.entries;
	assert.equal(build.fileCount, 120);
	assert.equal(build.maxFileBytes, 64);
	assert.equal(build.maxFileName, '59.rlib');
});

test('sizeBreakdown: a subfolder holding almost everything is replaced by what is inside', () => {
	const rootPath = path.resolve('repo-root');
	const modules = path.join(rootPath, 'node_modules');
	const store = path.join(modules, '.pnpm');
	const file = (bytes: number) => ({ bytes, fileCount: 1, maxFileBytes: bytes });

	const [parent] = computeSizeBreakdown({
		rootPath,
		directoryMetrics: {
			[modules]: file(40),
			[path.join(modules, '.vite')]: file(60),
			[path.join(store, 'typescript', 'lib')]: file(500),
			[path.join(store, 'biome', 'bin')]: file(400),
		},
		options: { coverageTarget: 0.8, minItemPercent: 0.05 },
	}).parents;

	assert.deepEqual(
		parent.entries.map((e) => [e.kind, e.kind === 'others' ? e.folders : e.path, e.bytes]),
		[
			['folder', '.pnpm/typescript', 500],
			['folder', '.pnpm/biome', 400],
			// What sits next to the opened folder is still accounted for.
			['others', 1, 100],
		],
	);
});

test('sizeBreakdown: a subfolder that is mostly loose files stays a single entry', () => {
	const rootPath = path.resolve('repo-root');
	const videos = path.join(rootPath, 'assets', 'videos');
	const [parent] = computeSizeBreakdown({
		rootPath,
		directoryMetrics: {
			[videos]: { bytes: 950, fileCount: 3, maxFileBytes: 500, maxFileName: 'intro.mp4' },
			[path.join(videos, 'thumbs')]: { bytes: 50, fileCount: 9, maxFileBytes: 10, maxFileName: '1.png' },
		},
	}).parents;
	assert.deepEqual(parent.entries, [
		{
			kind: 'folder',
			path: 'videos',
			absolutePath: videos,
			bytes: 1000,
			fileCount: 12,
			maxFileBytes: 500,
			maxFileName: 'intro.mp4',
		},
	]);
});

test('sizeBreakdown: every byte and file is accounted for exactly once', () => {
	const rootPath = path.resolve('repo-root');
	const directoryMetrics: Record<string, { bytes: number; fileCount: number; maxFileBytes: number }> = {
		[rootPath]: { bytes: 500_000, fileCount: 2, maxFileBytes: 300_000 },
	};
	// Uneven, nested and partly without loose files, so that folders get opened at different depths.
	for (let i = 1; i <= 400; i++) {
		const segments = [`top${i % 7}`, `a${i % 5}`, `b${i % 11}`, `c${i % 3}`].slice(0, 1 + (i % 4));
		const bytes = i % 7 === 0 && i % 5 === 0 ? i * 5000 : i * 10;
		directoryMetrics[path.join(rootPath, ...segments)] = { bytes, fileCount: i, maxFileBytes: bytes };
	}
	const total = Object.values(directoryMetrics).reduce((sum, { bytes }) => sum + bytes, 0);

	const result = computeSizeBreakdown({ rootPath, directoryMetrics, options: { minItemPercent: 0.001 } });
	const listed = result.parents.reduce((sum, { bytes }) => sum + bytes, 0);
	assert.equal(listed + (result.hiddenParents?.bytes ?? 0), total);
	for (const { path: parentPath, bytes, fileCount, entries } of result.parents) {
		if (entries.length === 0) continue;
		const sum = (key: 'bytes' | 'fileCount') => entries.reduce((acc, entry) => acc + entry[key], 0);
		assert.deepEqual([sum('bytes'), sum('fileCount')], [bytes, fileCount], parentPath);
	}
});

test('sizeBreakdown: parent cap preserves ties and hidden totals', () => {
	const rootPath = path.resolve('repo-root');
	const file = (bytes: number) => ({ bytes, fileCount: 1, maxFileBytes: bytes });
	const result = computeSizeBreakdown({
		rootPath,
		directoryMetrics: {
			[path.join(rootPath, 'src', 'utils')]: file(1000),
			[path.join(rootPath, 'docs', 'content')]: file(1000),
			[path.join(rootPath, 'assets')]: file(100),
		},
		options: { minItemPercent: 0, maxItems: 1 },
	});
	assert.deepEqual(
		result.parents.map((p) => p.path),
		['src'],
	);
	assert.deepEqual(result.hiddenParents, { count: 2, bytes: 1100 });
});

test('sizeBreakdown: accepts the root in a different casing on Windows', { skip: process.platform !== 'win32' }, () => {
	const { parents } = computeSizeBreakdown({
		rootPath: 'c:\\repo',
		directoryMetrics: { 'C:\\Repo\\Src\\Lib': { bytes: 10, fileCount: 1, maxFileBytes: 10 } },
	});
	assert.equal(parents[0]?.path, 'Src');
});

test('sizeBreakdown policy: clamps invalid ratios and keeps positive thresholds', () => {
	const policy = BreakdownSelectionPolicy.fromRaw({
		coverageTarget: 2,
		minItemPercent: -1,
		maxItems: 0,
	});

	assert.equal(policy.coverageTarget, 1);
	assert.equal(policy.minItemPercent, 0);
	assert.equal(policy.maxItems, 1);
});

test('size formatters: rows say whether they count a folder or its loose files', () => {
	assert.equal(formatBreakdownParentPath(SIZE_BREAKDOWN_ROOT_SEGMENT), 'Files in project root');
	assert.equal(formatBreakdownParentPath('src'), 'src');
	assert.equal(formatBreakdownEntryName({ kind: 'folder', path: 'a/b' }), 'a/b');
	assert.equal(formatBreakdownEntryName({ kind: 'files', path: 'a/b' }), 'direct files in a/b');
	assert.equal(formatBreakdownEntryName({ kind: 'files', path: '.' }), 'direct files');
	assert.equal(formatOthersName({ folders: 1200 }), 'others (1,200 folders)');
	assert.equal(formatOthersName({ folders: 1 }), 'others (1 folder)');
	assert.equal(formatOthersName({ folders: 0 }), 'other files');
});

test('size formatters: scan counts carry their unit', () => {
	assert.equal(
		formatScanSummaryValue({ directoriesScanned: 20_749, duration: 2700 }, 'directoriesScanned'),
		'20,749 folders',
	);
	assert.equal(formatScanSummaryValue({ directoriesScanned: 1, duration: 0 }, 'directoriesScanned'), '1 folder');
	assert.equal(
		formatLoadingLabel(true, { bytesScanned: 1024, directoriesScanned: 5321 }),
		'Scanning… 1.0 KB (5,321 folders)',
	);
});

test('row labels: screen readers get the value, not only the action', () => {
	assert.equal(formatRowLabel('src', '1.0 KB', 'Reveal in Explorer'), 'src, 1.0 KB. Reveal in Explorer');
});
