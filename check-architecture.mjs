import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
	isCallExpression,
	isExportDeclaration,
	isImportDeclaration,
	isImportEqualsDeclaration,
	isImportTypeNode,
	isStringLiteral,
	SyntaxKind,
} from 'typescript/unstable/ast';
import { API } from 'typescript/unstable/sync';

const root = process.cwd();
const relative = (file) => path.relative(root, file).split(path.sep).join('/');
const isContract = (file) => /^src\/modules\/[^/]+\/contracts(?:\/|\.ts$)/.test(file);
const moduleOf = (file) => /^src\/modules\/([^/]+)\//.exec(file)?.[1];

function checkDependency(from, to) {
	const module = moduleOf(from);
	const targetModule = moduleOf(to);
	if (from.startsWith('src/shared/')) {
		return to.startsWith('src/shared/') ? undefined : 'shared must be independent of capabilities and adapters';
	}
	if (module) {
		if (targetModule && targetModule !== module) return 'capabilities must not depend on each other';
		if (!targetModule && !to.startsWith('src/shared/')) return 'modules must not depend on adapters';
		if (isContract(from) && !isContract(to)) return 'public data contracts must be independent of implementation';
		if (from.includes('/domain/')) {
			if (to.includes('/application/') || to.endsWith('/api.ts')) return 'domain must not depend on application';
			if (to.startsWith('src/shared/') && !/^src\/shared\/(pathing\/|numericValueObjects\.ts$)/.test(to)) {
				return 'domain must not depend on I/O ports or execution lifecycle';
			}
		}
		return undefined;
	}
	if (targetModule && !isContract(to) && !to.endsWith('/api.ts'))
		return 'consumers must use a module API or public contract';
	if (from.startsWith('src/adapters/webview/ui/')) {
		return to.startsWith('src/adapters/webview/ui/') ||
			to === 'src/adapters/webview/protocol.ts' ||
			to.startsWith('src/adapters/presentation/')
			? undefined
			: 'webview UI must use its protocol, not host/application code';
	}
	if (from === 'src/adapters/webview/protocol.ts') {
		return isContract(to) ? undefined : 'webview protocol may only depend on public data contracts';
	}
	if (from.startsWith('src/adapters/presentation/')) {
		return to.startsWith('src/adapters/presentation/') || isContract(to)
			? undefined
			: 'presentation utilities must stay browser-safe';
	}
	if (from.startsWith('src/adapters/') && to.startsWith('src/adapters/webview/ui/'))
		return 'host adapters must not import UI implementation';
	if (from.startsWith('src/adapters/') && to === 'src/extension.ts')
		return 'adapters must not import the composition root';
	return undefined;
}

function moduleSpecifiers(source) {
	const imports = [];
	function visit(node) {
		if (isImportDeclaration(node) || isExportDeclaration(node)) {
			if (node.moduleSpecifier) imports.push(node.moduleSpecifier.text);
		} else if (isImportTypeNode(node)) {
			imports.push(node.argument.literal.text);
		} else if (isImportEqualsDeclaration(node)) {
			imports.push(node.moduleReference.expression?.text);
		} else if (
			isCallExpression(node) &&
			(node.expression.kind === SyntaxKind.ImportKeyword || node.expression.text === 'require')
		) {
			assert.ok(
				node.arguments[0] && isStringLiteral(node.arguments[0]),
				`${source.fileName}: dependency paths must be static`,
			);
			imports.push(node.arguments[0].text);
		}
		node.forEachChild(visit);
	}
	visit(source);
	return imports;
}

function resolveImport(from, specifier) {
	const base = path.resolve(path.dirname(from), specifier).replace(/\.js$/, '');
	const resolved = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(
		(file) => fs.existsSync(file) && fs.statSync(file).isFile(),
	);
	assert.ok(resolved, `${from}: unresolved dependency ${specifier}`);
	return relative(resolved);
}

const api = new API();
const graph = new Map();
const failures = [];
try {
	const snapshot = api.updateSnapshot({
		openProjects: ['tsconfig.extension.json', 'src/adapters/webview/ui/tsconfig.json'],
	});
	for (const { program } of snapshot.getProjects()) {
		for (const file of program.getSourceFileNames()) {
			const from = relative(file);
			if (!from.startsWith('src/') || graph.has(from)) continue;
			const dependencies = [];
			for (const specifier of moduleSpecifiers(program.getSourceFile(file))) {
				assert.equal(typeof specifier, 'string', `${from}: unsupported dependency syntax`);
				if (!specifier.startsWith('.')) {
					if ((moduleOf(from) || from.startsWith('src/shared/')) && specifier !== 'node:path') {
						failures.push(`${from}: inner code cannot import ${specifier}`);
					}
					if (
						isContract(from) ||
						from.startsWith('src/adapters/presentation/') ||
						from === 'src/adapters/webview/protocol.ts' ||
						(from.startsWith('src/adapters/webview/ui/') && !/^(preact(?:\/|$)|lucide-preact$)/.test(specifier))
					) {
						failures.push(`${from}: browser contract/presentation cannot import ${specifier}`);
					}
					continue;
				}
				const to = resolveImport(file, specifier);
				dependencies.push(to);
				const violation = checkDependency(from, to);
				if (violation) failures.push(`${from} -> ${to}: ${violation}`);
			}
			graph.set(from, dependencies);
		}
	}
	snapshot.dispose();
} finally {
	api.close();
}

// Every source file must belong to a checked TS project, including newly added files.
for (const file of fs.readdirSync('src', { recursive: true })) {
	if (!/\.tsx?$/.test(file)) continue;
	const source = `src/${file.split(path.sep).join('/')}`;
	assert.ok(graph.has(source), `${source}: not covered by an architecture/typecheck project`);
}

const visited = new Set();
function visit(file, ancestors = []) {
	assert.ok(!ancestors.includes(file), `Dependency cycle: ${[...ancestors, file].join(' -> ')}`);
	if (visited.has(file)) return;
	visited.add(file);
	for (const dependency of graph.get(file) ?? []) visit(dependency, [...ancestors, file]);
}
for (const file of graph.keys()) visit(file);
assert.deepEqual(failures, [], 'Architecture boundary violations');
console.log(`Architecture: ${graph.size} source files checked; boundaries and dependency graph valid.`);
