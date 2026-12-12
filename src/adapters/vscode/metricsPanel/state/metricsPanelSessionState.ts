import type * as vscode from 'vscode';
import { ScanRoot } from '../../../../shared/pathing/scanRoot';
import type { ScanKind } from '../../types';

export interface PanelRequest {
	readonly kind: ScanKind;
	readonly root: ScanRoot;
}

/** Owns the open panel's requests and editor placement, not application scan state. */
export class MetricsPanelSessionState {
	private root: ScanRoot | undefined;
	private readonly requests = new Map<ScanKind, PanelRequest>();
	private preferredEditorColumn: vscode.ViewColumn | undefined;

	updatePreferredEditorColumnFrom(editor: vscode.TextEditor | undefined): void {
		if (!editor) return;
		const scheme = editor.document.uri.scheme;
		if (scheme === 'file' || scheme === 'untitled') this.preferredEditorColumn = editor.viewColumn;
	}

	getPreferredEditorColumn(): vscode.ViewColumn | undefined {
		return this.preferredEditorColumn;
	}

	syncPanelRootPath(rootPath: string): void {
		const root = ScanRoot.fromPath(rootPath);
		if (!root) return;
		if (this.root && !this.root.equals(root)) this.requests.clear();
		this.root = root;
	}

	/** Coalesces duplicate commands while the same panel request is pending. */
	beginRequest(kind: ScanKind): PanelRequest | undefined {
		if (!this.root || this.requests.has(kind)) return undefined;
		const request = { kind, root: this.root };
		this.requests.set(kind, request);
		return request;
	}

	isCurrentRequest(request: PanelRequest, rootPath: string | undefined): boolean {
		const root = ScanRoot.fromPath(rootPath);
		return this.requests.get(request.kind) === request && Boolean(root?.equals(request.root));
	}

	finishRequest(request: PanelRequest): void {
		if (this.requests.get(request.kind) === request) this.requests.delete(request.kind);
	}

	/** Invalidates completions from a closed/reset panel, including a rapid reopen on the same root. */
	clearInternals(): void {
		this.root = undefined;
		this.requests.clear();
	}
}
