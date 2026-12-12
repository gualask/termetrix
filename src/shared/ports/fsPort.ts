export type DirEntry = {
	name: string;
	isDirectory(): boolean;
	isFile(): boolean;
	isSymbolicLink(): boolean;
};

export type StatLike = { size: number };

/**
 * Filesystem contract shared by the Size and LOC applications.
 * Implemented by the Node filesystem adapter.
 */
export interface FsPort {
	readDir(dirPath: string): Promise<ReadonlyArray<DirEntry>>;
	stat(absolutePath: string): Promise<StatLike>;
	readFile(absolutePath: string, encoding: 'utf8'): Promise<string>;
}
