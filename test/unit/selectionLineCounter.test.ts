import assert from 'node:assert/strict';
import test from 'node:test';

import {
	countSelectedLines,
	getSelectedLineCount,
	getSelectedLineCountFromSelections,
	type SelectionLike,
	type TextEditorLike,
} from '../../src/adapters/vscode/statusBar/selectionLines/selectionLineCounter';

function selection(startLine: number, endLine: number, endCharacter: number): SelectionLike {
	return { isEmpty: false, start: { line: startLine }, end: { line: endLine, character: endCharacter } };
}

test('selectionLineCounter: a cursor without a selection counts no lines', () => {
	assert.equal(countSelectedLines({ isEmpty: true, start: { line: 3 }, end: { line: 3, character: 7 } }), 0);
});

test('selectionLineCounter: the first and last line count even when only partly selected', () => {
	assert.equal(countSelectedLines(selection(2, 2, 5)), 1);
	assert.equal(countSelectedLines(selection(2, 5, 1)), 4);
});

test('selectionLineCounter: selecting whole lines does not count the line where the selection stops', () => {
	assert.equal(countSelectedLines(selection(2, 3, 0)), 1);
	assert.equal(countSelectedLines(selection(2, 5, 0)), 3);
});

test('selectionLineCounter: getSelectedLineCount returns zero without active editor', () => {
	assert.equal(getSelectedLineCount(undefined), 0);
});

test('selectionLineCounter: getSelectedLineCount uses active editor selection', () => {
	const editor: TextEditorLike = {
		selection: selection(10, 12, 4),
	};

	assert.equal(getSelectedLineCount(editor), 3);
});

test('selectionLineCounter: getSelectedLineCountFromSelections uses primary selection', () => {
	const selections = [selection(1, 2, 4), selection(10, 20, 4)];

	assert.equal(getSelectedLineCountFromSelections(selections), 2);
	assert.equal(getSelectedLineCountFromSelections([]), 0);
});
