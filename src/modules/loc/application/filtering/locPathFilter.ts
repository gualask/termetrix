import { DEFAULT_EXCLUDES } from '../../domain/locConfig';
import { type GitIgnoreRule, isGitIgnored } from './gitignore';

/**
 * Evaluates whether a relative path should be excluded from LOC scanning.
 * Single responsibility: filtering rules (default excludes + gitignore).
 */
export class LocPathFilter {
	/**
	 * Default exclusions - matches common build/dependency directories at any depth.
	 * HOT PATH: a single alternation runs for every entry. Both separators are accepted because
	 * traversal paths use the platform one.
	 */
	private readonly excludePattern = new RegExp(
		`(?:^|[\\\\/])(?:${DEFAULT_EXCLUDES.map(escapeRegExp).join('|')})(?:$|[\\\\/])`,
	);

	/**
	 * Returns `true` when `relativePath` should be excluded from the LOC scan.
	 * Default directory exclusions are checked first for a fast common-case skip, then gitignore rules.
	 * @param relativePath - Path relative to the scan root.
	 * @param gitignoreRules - Effective gitignore rules for the current directory depth.
	 * @param isDirectory - Whether `relativePath` refers to a directory (affects `dir/` rules).
	 */
	shouldSkip(relativePath: string, gitignoreRules: GitIgnoreRule[], isDirectory = true): boolean {
		// Default excludes are applied before `.gitignore` for a fast common-case skip.
		return this.excludePattern.test(relativePath) || isGitIgnored(relativePath, gitignoreRules, isDirectory);
	}
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
