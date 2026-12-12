import * as path from 'node:path';

function unsupported(api: string): never {
	throw new Error(`VS Code API is unavailable in unit tests: ${api}`);
}

// What adapter wiring tests need from the editor. Every other API fails explicitly.

export class Disposable {
	constructor(private readonly cleanup: () => void) {}
	dispose(): void {
		this.cleanup();
	}
	static from(...items: { dispose(): void }[]): Disposable {
		return new Disposable(() => {
			for (const item of items) item.dispose();
		});
	}
}

export class EventEmitter<T> {
	private readonly listeners = new Set<(event: T) => void>();
	readonly event = (listener: (event: T) => void) => {
		this.listeners.add(listener);
		return new Disposable(() => {
			this.listeners.delete(listener);
		});
	};
	fire(event: T): void {
		for (const listener of this.listeners) listener(event);
	}
	dispose(): void {
		this.listeners.clear();
	}
}

export class MarkdownString {
	constructor(
		public value = '',
		public supportThemeIcons = false,
	) {}
	appendMarkdown(text: string): this {
		this.value += text;
		return this;
	}
	appendText(text: string): this {
		this.value += text;
		return this;
	}
}

export class ThemeIcon {
	constructor(readonly id: string) {}
}

export class TabInputWebview {
	constructor(readonly viewType: string) {}
}

export const ViewColumn = { Beside: -2, One: 1 };

export const Uri = {
	joinPath: (base: { fsPath: string }, ...segments: string[]) => ({ fsPath: path.join(base.fsPath, ...segments) }),
};

export const commands = {
	/** Tests that expect a command replace this. */
	executeCommand: (_command: string, ..._args: unknown[]): Promise<unknown> => unsupported('commands.executeCommand'),
};

type FolderLike = { name: string; uri: { fsPath: string } };
type EditorLike = { document: { uri: { fsPath: string } } };

/** Runtime stand-in that fails explicitly if a unit test reaches a VS Code API. */
export const window = {
	/** Editor state is plain data: tests set it directly. */
	activeTextEditor: undefined as EditorLike | undefined,
	createOutputChannel: () => unsupported('window.createOutputChannel'),
	createWebviewPanel: (..._args: unknown[]): unknown => unsupported('window.createWebviewPanel'),
	tabGroups: {
		all: [] as { tabs: { input: unknown }[] }[],
		close: async (_tabs: readonly unknown[]): Promise<boolean> => unsupported('window.tabGroups.close'),
	},
	onDidChangeActiveTextEditor: new EventEmitter<undefined>().event,
};

/** Runtime stand-in that fails explicitly if a unit test reaches a VS Code API. */
export const workspace = {
	/** Workspace state is plain data: tests set it directly. */
	workspaceFolders: undefined as FolderLike[] | undefined,
	getWorkspaceFolder: (uri: { fsPath: string }): FolderLike | undefined =>
		workspace.workspaceFolders?.find((folder) => uri.fsPath.startsWith(folder.uri.fsPath + path.sep)),
	getConfiguration: () => unsupported('workspace.getConfiguration'),
};
