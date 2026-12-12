function unsupported(api: string): never {
	throw new Error(`VS Code API is unavailable in unit tests: ${api}`);
}

/** Event/disposal primitives for adapter wiring tests. Other editor APIs fail explicitly. */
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

/** Runtime stand-in that fails explicitly if a unit test reaches a VS Code API. */
export const window = {
	createOutputChannel: () => unsupported('window.createOutputChannel'),
	onDidChangeActiveTextEditor: new EventEmitter<undefined>().event,
};

/** Runtime stand-in that fails explicitly if a unit test reaches a VS Code API. */
export const workspace = {
	getConfiguration: () => unsupported('workspace.getConfiguration'),
};
