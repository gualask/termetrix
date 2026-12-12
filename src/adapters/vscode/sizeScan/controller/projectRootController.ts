import * as vscode from 'vscode';
import { ScanRoot } from '../../../../shared/pathing/scanRoot';

export interface ProjectRootControllerOptions {
	onRootChanged: (rootPath: string) => void;
}

/**
 * Tracks the current project root and handles debounced switching when the active editor changes.
 * Single responsibility: root selection + debounce lifecycle.
 */
export class ProjectRootController {
	private currentRoot: ScanRoot | undefined;
	private debounceTimer: NodeJS.Timeout | undefined;

	/**
	 * Creates a project root controller.
	 * @param options - Callbacks invoked on root change events.
	 */
	constructor(private options: ProjectRootControllerOptions) {}

	/**
	 * Initializes the root from the current active editor, falling back to the first workspace folder
	 * when no editor is active or its document is outside the workspace (untitled, user settings, ...).
	 * @returns void
	 */
	initializeFromActiveEditor(): void {
		const editor = vscode.window.activeTextEditor;
		const editorRoot = editor && this.getRootForEditor(editor);
		this.currentRoot = ScanRoot.fromPath(editorRoot ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath);
	}

	/**
	 * Returns the current root path (if any).
	 * @returns Current root path.
	 */
	getCurrentRoot(): string | undefined {
		return this.currentRoot?.path;
	}

	/**
	 * Returns the current workspace folder name when several folders are open.
	 * With a single folder the name adds nothing, so consumers get `undefined`.
	 */
	getCurrentRootLabel(): string | undefined {
		const folders = vscode.workspace.workspaceFolders ?? [];
		if (folders.length < 2) return undefined;
		return folders.find((folder) => ScanRoot.fromPath(folder.uri.fsPath)?.equals(this.currentRoot))?.name;
	}

	/**
	 * Handles active editor changes and emits a debounced root change when needed.
	 * @param editor - Active editor.
	 * @param debounceMs - Debounce time in milliseconds.
	 * @returns void
	 */
	handleEditorChange(editor: vscode.TextEditor, debounceMs: number): void {
		const newRoot = ScanRoot.fromPath(this.getRootForEditor(editor));

		// An editor outside the workspace says nothing about the root: keep the current or pending one.
		if (!newRoot) return;

		// The latest editor decides: going back to the current root withdraws a pending switch.
		this.clearPendingSwitch();
		if (this.currentRoot?.equals(newRoot)) return;

		this.debounceTimer = setTimeout(() => {
			this.debounceTimer = undefined;
			// Only commit the new root after the editor settles to avoid thrashing on fast switches.
			this.currentRoot = newRoot;
			this.options.onRootChanged(newRoot.path);
		}, debounceMs);
	}

	/**
	 * Disposes internal timers.
	 * @returns void
	 */
	dispose(): void {
		this.clearPendingSwitch();
	}

	private clearPendingSwitch(): void {
		clearTimeout(this.debounceTimer);
		this.debounceTimer = undefined;
	}

	/**
	 * Returns the workspace folder root for a given editor.
	 * @param editor - Active editor.
	 * @returns Root folder path or undefined.
	 */
	private getRootForEditor(editor: vscode.TextEditor): string | undefined {
		const projectFolder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
		return projectFolder?.uri.fsPath;
	}
}
