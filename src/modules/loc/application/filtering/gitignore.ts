import * as path from 'node:path';
import type { FsPort } from '../../../../shared/ports/fsPort';

export interface GitIgnoreRule {
	negated: boolean;
	regex: RegExp;
	/**
	 * For directory-only rules (`dir/`): matcher applied to file paths.
	 * It only matches descendants of the directory, never a file whose own
	 * name matches the pattern (git semantics). Absent for regular rules.
	 */
	fileRegex?: RegExp;
}

const BACKSLASH_REGEX = /\\/g;
const TRAILING_WHITESPACE_REGEX = /\s+$/;
const LINE_SPLIT_REGEX = /\r?\n/;
const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g;
const BRACKET_SPECIAL_CHARS = /[\\[\]^]/;

/**
 * Normalizes a path to POSIX separators for gitignore matching.
 * @param value - Path using platform separators.
 * @returns POSIX-normalized path.
 */
function toPosixPath(value: string): string {
	return value.replace(BACKSLASH_REGEX, '/');
}

/**
 * Translates a bracket expression (`[abc]`, `[a-z]`, `[!a]`) starting at `start`.
 * @param pattern - Glob pattern.
 * @param start - Index of the opening `[`.
 * @returns Regex fragment and index of the closing `]`, or undefined when the bracket is never closed.
 */
function bracketToRegex(pattern: string, start: number): { regex: string; end: number } | undefined {
	let i = start + 1;
	const negated = pattern[i] === '!' || pattern[i] === '^';
	if (negated) i++;

	let members = '';
	for (let first = true; i < pattern.length; i++, first = false) {
		let c = pattern[i];
		// A `]` in first position is a member, not the closing bracket.
		if (c === ']' && !first) {
			// Wildcards never match a path separator, not even through a negated class.
			return { regex: `(?!/)[${negated ? '^' : ''}${members}]`, end: i };
		}
		const escaped = c === '\\' && i + 1 < pattern.length;
		if (escaped) c = pattern[++i];
		members += BRACKET_SPECIAL_CHARS.test(c) || (escaped && c === '-') ? `\\${c}` : c;
	}
	return undefined;
}

/**
 * Translates a run of `*` starting at `start`.
 * `**` crosses directories only when it fills a whole path segment; any other run behaves like `*`.
 * @param pattern - Glob pattern.
 * @param start - Index of the first `*` in the run.
 * @returns Regex fragment and index of the last consumed character.
 */
function starsToRegex(pattern: string, start: number): { regex: string; end: number } {
	let next = start + 1;
	while (pattern[next] === '*') next++;

	const opensSegment = start === 0 || pattern[start - 1] === '/';
	if (next - start < 2 || !opensSegment) return { regex: '[^/]*', end: next - 1 };

	if (next === pattern.length) return { regex: '.+', end: next - 1 };
	// Consume the separator too: `a/**/b` also matches `a/b`.
	if (pattern[next] === '/') return { regex: '(?:.*/)?', end: next };
	return { regex: '[^/]*', end: next - 1 };
}

/**
 * Converts a gitignore-style glob pattern into a regex fragment.
 *
 * Supported tokens:
 * - `*` and `?` match within a single path segment (no `/`)
 * - `**` as a whole segment matches across path segments
 * - `[...]` matches one character of a class
 * - `\` escapes the next character
 * @param pattern - Gitignore-style glob pattern.
 * @returns Regex fragment (without anchors) implementing the glob semantics.
 */
function globToRegex(pattern: string): string {
	let out = '';
	for (let i = 0; i < pattern.length; i++) {
		let c = pattern[i];

		if (c === '?') {
			out += '[^/]';
			continue;
		}

		const token = c === '*' ? starsToRegex(pattern, i) : c === '[' ? bracketToRegex(pattern, i) : undefined;
		if (token) {
			out += token.regex;
			i = token.end;
			continue;
		}

		// Literal character; `\X` means "treat X literally" even if it would be a glob token.
		if (c === '\\' && i + 1 < pattern.length) c = pattern[++i];
		out += c.replace(REGEX_SPECIAL_CHARS, '\\$&');
	}
	return out;
}

type ParsedGitIgnoreLine = {
	negated: boolean;
	anchored: boolean;
	directoryOnly: boolean;
	pattern: string;
};

/**
 * Parses a single `.gitignore` line into a simplified rule representation.
 * Returns `null` for empty/comment lines.
 * @param rawLine - Raw line from `.gitignore`.
 * @returns Parsed rule fields, or null when the line should be ignored.
 */
function parseGitIgnoreLine(rawLine: string): ParsedGitIgnoreLine | null {
	// Best-effort gitignore parsing; correctness is "good enough" for LOC scanning filters.
	let line = rawLine.replace(TRAILING_WHITESPACE_REGEX, '');
	if (!line) return null;

	// A leading `\#` or `\!` is a literal: the escape is resolved by the glob translation.
	if (line.startsWith('#')) return null;

	let negated = false;
	if (line.startsWith('!')) {
		negated = true;
		line = line.slice(1);
	}
	if (!line) return null;

	let directoryOnly = false;
	if (line.endsWith('/')) {
		directoryOnly = true;
		line = line.slice(0, -1);
	}

	// A separator at the start or in the middle ties the pattern to the directory owning the file.
	const anchored = line.includes('/');
	if (line.startsWith('/')) line = line.slice(1);
	if (!line) return null;

	return { negated, anchored, directoryOnly, pattern: line };
}

/**
 * Compiles a parsed gitignore rule into a RegExp for matching POSIX paths.
 *
 * When `dirPrefix` is provided (for nested `.gitignore` files), patterns are
 * scoped to that subdirectory: anchored patterns match only at the top of the
 * subdirectory; unanchored patterns match at any depth within it.
 * @param parsed - Parsed gitignore line (excluding negation).
 * @param dirPrefix - POSIX-relative path of the directory owning this rule (omit for root).
 * @returns Compiled RegExp.
 * @throws {SyntaxError} When the pattern holds an invalid range such as `[z-a]`.
 */
function compileRuleRegexes(
	parsed: Omit<ParsedGitIgnoreLine, 'negated'>,
	dirPrefix?: string,
): Pick<GitIgnoreRule, 'regex' | 'fileRegex'> {
	// HOT PATH: these run for every entry against every rule. A root rule that applies at any depth
	// looks for a segment boundary, and everything else is tied to the start: an unanchored `.*`
	// would be retried from each position of the path.
	const prefix = dirPrefix ? `^${dirPrefix.replace(REGEX_SPECIAL_CHARS, '\\$&')}/` : '';
	const anyDepth = dirPrefix ? `${prefix}(?:.*/)?` : '(?:^|/)';
	const core = (parsed.anchored ? prefix || '^' : anyDepth) + globToRegex(parsed.pattern);

	if (!parsed.directoryOnly) return { regex: new RegExp(`${core}$`) };

	return {
		// Directory paths: match the directory itself or any descendant.
		regex: new RegExp(`${core}(?:/.*)?$`),
		// File paths: only descendants (a file named like the pattern is not ignored).
		fileRegex: new RegExp(`${core}/.*$`),
	};
}

/**
 * Parses all lines from a `.gitignore` file content into compiled rules.
 * @param content - Raw file content.
 * @param dirPrefix - POSIX-relative directory path to scope the rules (omit for root).
 * @returns List of compiled rules, in file order.
 */
function parseGitIgnoreContent(content: string, dirPrefix?: string): GitIgnoreRule[] {
	const rules: GitIgnoreRule[] = [];
	for (const rawLine of content.split(LINE_SPLIT_REGEX)) {
		const parsed = parseGitIgnoreLine(rawLine);
		if (!parsed) continue;
		try {
			rules.push({ negated: parsed.negated, ...compileRuleRegexes(parsed, dirPrefix) });
		} catch {
			// An invalid pattern matches nothing; it must not discard the other rules of the file.
		}
	}
	return rules;
}

/**
 * Loads `.gitignore` rules from the repo root (best-effort).
 * When no `.gitignore` exists, returns an empty rule set.
 * @param rootPath - Root directory path containing `.gitignore`.
 * @returns List of compiled rules, in file order.
 */
export async function loadGitIgnoreRules(rootPath: string, fs: FsPort): Promise<GitIgnoreRule[]> {
	const gitignorePath = path.join(rootPath, '.gitignore');
	try {
		const content = await fs.readFile(gitignorePath, 'utf8');
		return parseGitIgnoreContent(content);
	} catch {
		return [];
	}
}

/**
 * Loads `.gitignore` rules from a nested directory (best-effort).
 * Patterns are compiled relative to `relativeDir` so they match correctly
 * against root-relative paths used throughout the LOC engine.
 * @param dirPath - Absolute path of the directory containing `.gitignore`.
 * @param relativeDir - Path of that directory relative to the scan root (OS separators).
 * @returns List of compiled rules, in file order. Empty when no `.gitignore` exists.
 */
export async function loadNestedGitIgnoreRules(
	dirPath: string,
	relativeDir: string,
	fs: FsPort,
): Promise<GitIgnoreRule[]> {
	const gitignorePath = path.join(dirPath, '.gitignore');
	try {
		const content = await fs.readFile(gitignorePath, 'utf8');
		return parseGitIgnoreContent(content, toPosixPath(relativeDir));
	} catch {
		return [];
	}
}

/**
 * Returns true if `relativePath` should be ignored by the provided gitignore rules.
 *
 * Rules are applied in order; later matches override earlier ones (including negation).
 * @param relativePath - Path relative to the scan root.
 * @param rules - Compiled rules from `.gitignore`.
 * @param isDirectory - Whether `relativePath` refers to a directory. Directory-only
 * rules (`dir/`) never match a file whose own name matches the pattern.
 * @returns True when the path should be ignored.
 */
export function isGitIgnored(relativePath: string, rules: GitIgnoreRule[], isDirectory = true): boolean {
	if (rules.length === 0) return false;
	const posix = toPosixPath(relativePath);

	// Later rules override earlier ones, so the last matching rule decides:
	// iterate backwards and stop at the first match.
	for (let i = rules.length - 1; i >= 0; i--) {
		const rule = rules[i];
		const regex = isDirectory ? rule.regex : (rule.fileRegex ?? rule.regex);
		if (regex.test(posix)) return !rule.negated;
	}
	return false;
}
