import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import test from 'node:test';
import { NodeFsPort } from '../../src/adapters/node/nodeFsPort';
import {
	isGitIgnored,
	loadGitIgnoreRules,
	loadNestedGitIgnoreRules,
} from '../../src/modules/loc/application/filtering/gitignore';

async function createTempRoot(t: test.TestContext): Promise<string> {
	const base = path.resolve('out-test', 'tmp');
	await fs.mkdir(base, { recursive: true });
	const root = await fs.mkdtemp(path.join(base, 'gitignore-'));
	t.after(async () => {
		await fs.rm(root, { recursive: true, force: true });
	});
	return root;
}

test('gitignore: directory-only rules match at any depth', async (t) => {
	const root = await createTempRoot(t);
	await fs.writeFile(path.join(root, '.gitignore'), ['dist/', ''].join('\n'));

	const rules = await loadGitIgnoreRules(root, new NodeFsPort());
	assert.equal(isGitIgnored('dist/app.js', rules), true);
	assert.equal(isGitIgnored('packages/pkg/dist/app.js', rules), true);
	assert.equal(isGitIgnored('src/distinct/app.js', rules), false);
});

test('gitignore: directory-only rule does not match a file with the same name', async (t) => {
	const root = await createTempRoot(t);
	await fs.writeFile(path.join(root, '.gitignore'), ['build/', ''].join('\n'));

	const rules = await loadGitIgnoreRules(root, new NodeFsPort());
	// A *file* named `build` is not ignored by `build/` (git semantics).
	assert.equal(isGitIgnored('build', rules, false), false);
	assert.equal(isGitIgnored('src/build', rules, false), false);
	// The *directory* and anything inside it are ignored.
	assert.equal(isGitIgnored('build', rules, true), true);
	assert.equal(isGitIgnored('build/app.js', rules, false), true);
});

test('gitignore: negation overrides previous matches', async (t) => {
	const root = await createTempRoot(t);
	await fs.writeFile(path.join(root, '.gitignore'), ['dist/', '!dist/keep.txt', ''].join('\n'));

	const rules = await loadGitIgnoreRules(root, new NodeFsPort());
	assert.equal(isGitIgnored('dist/app.js', rules), true);
	assert.equal(isGitIgnored('dist/keep.txt', rules), false);
});

test('gitignore: anchored patterns apply only at repo root', async (t) => {
	const root = await createTempRoot(t);
	await fs.writeFile(path.join(root, '.gitignore'), ['/dist/', ''].join('\n'));

	const rules = await loadGitIgnoreRules(root, new NodeFsPort());
	assert.equal(isGitIgnored('dist/app.js', rules), true);
	assert.equal(isGitIgnored('packages/pkg/dist/app.js', rules), false);
});

test('gitignore: nested unanchored rule matches at any depth within subdirectory', async (t) => {
	const root = await createTempRoot(t);
	const subDir = path.join(root, 'packages', 'foo');
	await fs.mkdir(subDir, { recursive: true });
	await fs.writeFile(path.join(subDir, '.gitignore'), ['build', ''].join('\n'));

	const fsPort = new NodeFsPort();
	const nested = await loadNestedGitIgnoreRules(subDir, path.join('packages', 'foo'), fsPort);

	// Should match files inside packages/foo/build at any depth.
	assert.equal(isGitIgnored('packages/foo/build', nested), true);
	assert.equal(isGitIgnored('packages/foo/src/build', nested), true);
	// Should NOT match files outside the subdirectory.
	assert.equal(isGitIgnored('build', nested), false);
	assert.equal(isGitIgnored('packages/bar/build', nested), false);
});

test('gitignore: nested anchored rule matches only at top of subdirectory', async (t) => {
	const root = await createTempRoot(t);
	const subDir = path.join(root, 'packages', 'foo');
	await fs.mkdir(subDir, { recursive: true });
	await fs.writeFile(path.join(subDir, '.gitignore'), ['/build', ''].join('\n'));

	const fsPort = new NodeFsPort();
	const nested = await loadNestedGitIgnoreRules(subDir, path.join('packages', 'foo'), fsPort);

	// Anchored: matches packages/foo/build but not packages/foo/src/build.
	assert.equal(isGitIgnored('packages/foo/build', nested), true);
	assert.equal(isGitIgnored('packages/foo/src/build', nested), false);
	// Still does not bleed outside the subdirectory.
	assert.equal(isGitIgnored('build', nested), false);
});

test('gitignore: patterns follow git semantics', async (t) => {
	// Expected values verified with `git check-ignore`.
	const cases: Array<[pattern: string, path: string, ignored: boolean]> = [
		// A separator in the middle anchors the pattern.
		['docs/build', 'docs/build', true],
		['docs/build', 'packages/x/docs/build', false],
		// `**` as a whole segment also matches zero directories.
		['**/gen', 'gen', true],
		['**/gen', 'src/gen', true],
		['a/**/b', 'a/b', true],
		['a/**/b', 'a/1/2/b', true],
		['a/**/b', 'src/a/b', false],
		['gen/**', 'gen/a.ts', true],
		['gen/**', 'gen', false],
		// Elsewhere it behaves like `*`.
		['a**b.ts', 'a12b.ts', true],
		['x**y', 'x/y', false],
		// Character classes.
		['[Oo]bj/', 'obj', true],
		['[Oo]bj/', 'src/Obj', true],
		['f[0-9].ts', 'f1.ts', true],
		['f[0-9].ts', 'fa.ts', false],
		['g[!a].ts', 'gb.ts', true],
		['g[!a].ts', 'ga.ts', false],
		['h[]x].ts', 'h].ts', true],
		// Escapes make the next character literal.
		['\\!keep.ts', '!keep.ts', true],
		['\\#note', '#note', true],
		['sp\\*.ts', 'spx.ts', false],
		// Regex metacharacters are literal.
		['dots.d.ts', 'dotsxdxts', false],
	];
	for (const [pattern, relativePath, ignored] of cases) {
		const root = await createTempRoot(t);
		await fs.writeFile(path.join(root, '.gitignore'), `${pattern}\n`);
		const rules = await loadGitIgnoreRules(root, new NodeFsPort());
		assert.equal(isGitIgnored(relativePath, rules), ignored, `${pattern} on ${relativePath}`);
	}
});

test('gitignore: an invalid pattern does not discard the other rules', async (t) => {
	const root = await createTempRoot(t);
	await fs.writeFile(path.join(root, '.gitignore'), ['[z-a].ts', 'gen', ''].join('\n'));
	const rules = await loadGitIgnoreRules(root, new NodeFsPort());
	assert.equal(isGitIgnored('gen', rules), true);
});
