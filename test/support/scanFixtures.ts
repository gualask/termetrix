import type { FsPort } from '../../src/shared/ports/fsPort';

export function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: Error) => void;
	const promise = new Promise<T>((accept, fail) => {
		resolve = accept;
		reject = fail;
	});
	return { promise, resolve, reject };
}

/** A root containing one source file, with individual operations replaceable by delayed I/O. */
export function fileFs(overrides: Partial<FsPort> = {}): FsPort {
	return {
		readDir: async () => [
			{ name: 'index.ts', isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false },
		],
		stat: async () => ({ size: 42 }),
		readFile: async (path) => {
			if (path.endsWith('.gitignore')) throw Object.assign(new Error('File not found'), { code: 'ENOENT' });
			return 'const answer = 42;\n';
		},
		...overrides,
	};
}
