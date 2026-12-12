import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import type * as vscode from 'vscode';
import { ProjectRootController } from '../../src/adapters/vscode/sizeScan/controller/projectRootController';
import { window, workspace } from '../support/vscode';

const ROOT_A = path.resolve('workspace/a');
const ROOT_B = path.resolve('workspace/b');
const OUTSIDE = path.resolve('elsewhere/notes.md');
const DEBOUNCE_MS = 200;

function editorFor(fsPath: string): vscode.TextEditor {
	return { document: { uri: { fsPath } } } as vscode.TextEditor;
}

function setup(t: test.TestContext, params: { roots: string[]; activeFile?: string }) {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	workspace.workspaceFolders = params.roots.map((root) => ({ name: path.basename(root), uri: { fsPath: root } }));
	window.activeTextEditor = params.activeFile ? editorFor(params.activeFile) : undefined;
	t.after(() => {
		workspace.workspaceFolders = undefined;
		window.activeTextEditor = undefined;
	});

	const changes: string[] = [];
	const controller = new ProjectRootController({ onRootChanged: (root) => changes.push(root) });
	controller.initializeFromActiveEditor();
	return {
		controller,
		changes,
		open: (fsPath: string) => controller.handleEditorChange(editorFor(fsPath), DEBOUNCE_MS),
		settle: () => t.mock.timers.tick(DEBOUNCE_MS),
	};
}

test('project root: a file outside the workspace at startup falls back to the first folder', (t) => {
	const { controller } = setup(t, { roots: [ROOT_A, ROOT_B], activeFile: OUTSIDE });
	assert.equal(controller.getCurrentRoot(), ROOT_A);
});

test('project root: the active editor selects its folder at startup', (t) => {
	const { controller } = setup(t, { roots: [ROOT_A, ROOT_B], activeFile: path.join(ROOT_B, 'x.ts') });
	assert.equal(controller.getCurrentRoot(), ROOT_B);
});

test('project root: going back before the switch settles withdraws it', (t) => {
	const { controller, changes, open, settle } = setup(t, { roots: [ROOT_A, ROOT_B] });
	open(path.join(ROOT_B, 'y.ts'));
	open(path.join(ROOT_A, 'x.ts'));
	settle();
	assert.equal(controller.getCurrentRoot(), ROOT_A);
	assert.deepEqual(changes, []);
});

test('project root: a settled switch is committed once, and outside files do not affect it', (t) => {
	const { controller, changes, open, settle } = setup(t, { roots: [ROOT_A, ROOT_B] });
	open(path.join(ROOT_B, 'y.ts'));
	open(OUTSIDE);
	settle();
	open(path.join(ROOT_B, 'z.ts'));
	settle();
	assert.equal(controller.getCurrentRoot(), ROOT_B);
	assert.deepEqual(changes, [ROOT_B]);
});

test('project root: the folder label is exposed only when several folders are open', (t) => {
	const { controller } = setup(t, { roots: [ROOT_A, ROOT_B] });
	assert.equal(controller.getCurrentRootLabel(), 'a');
	workspace.workspaceFolders = workspace.workspaceFolders?.slice(0, 1);
	assert.equal(controller.getCurrentRootLabel(), undefined);
});
