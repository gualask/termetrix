/**
 * Comment syntax definition for a language.
 * Used by `countCodeLines` to exclude comment-only lines from the LOC count.
 */
export interface CommentDef {
	/** Single-line openers as char code sequences. E.g. [[47,47]] for '//', [[35]] for '#'. */
	single: ReadonlyArray<readonly [number] | readonly [number, number]>;
	/** Block comment opener/closer, or null if the language has no block comments. */
	multi: { opener: readonly number[]; closer: readonly number[]; nestable: boolean } | null;
	/**
	 * If true, track string literals to avoid false positives
	 * (e.g. `"// not a comment"` should not be treated as a comment).
	 */
	strings: boolean;
}

export interface LanguageDef {
	name: string;
	/** Comment syntax definition. If absent, falls back to countNonEmptyLines. */
	comments?: CommentDef;
}

// Char code constants
const SLASH = 47;
const STAR = 42;
const HASH = 35;
const DASH = 45;
const LT = 60;
const BANG = 33;
const GT = 62;
const QUOTE = 39;
const PAREN_OPEN = 40;
const PAREN_CLOSE = 41;
const SEMICOLON = 59;
const EQUALS = 61;
const BRACKET_OPEN = 91;
const BRACKET_CLOSE = 93;
const BRACE_OPEN = 123;
const BRACE_CLOSE = 125;

/** C-style comments: '//' and block comments (non-nestable). Used by TS, JS, Go, Java, C, C++, C#, Objective-C, Groovy, Solidity, Protocol Buffers, SCSS, Less. */
const C_STYLE: CommentDef = {
	single: [[SLASH, SLASH]],
	multi: { opener: [SLASH, STAR], closer: [STAR, SLASH], nestable: false },
	strings: true,
};

/** C-style comments with nestable block comments. Used by Rust, Kotlin, Scala, Swift, Dart. */
const C_STYLE_NESTABLE: CommentDef = {
	single: [[SLASH, SLASH]],
	multi: { opener: [SLASH, STAR], closer: [STAR, SLASH], nestable: true },
	strings: true,
};

/** Hash-only single-line comments. Used by Python, Ruby, Shell, Elixir, R, GraphQL. */
const HASH_ONLY: CommentDef = {
	single: [[HASH]],
	multi: null,
	strings: false,
};

/**
 * Best-effort Sass indented-syntax policy for approximate LOC. `#` introduces
 * id selectors/interpolation, never comments, and `//` opener lines are filtered.
 * Indentation-scoped continuation lines and `/*` loud comments are intentionally
 * not modeled and may count as code.
 */
const SASS_STYLE: CommentDef = {
	single: [[SLASH, SLASH]],
	multi: null,
	strings: false,
};

/** Hash and C-style single-line comments with C-style block comments. Used by PHP, Terraform. */
const HASH_AND_C: CommentDef = {
	single: [[HASH], [SLASH, SLASH]],
	multi: { opener: [SLASH, STAR], closer: [STAR, SLASH], nestable: false },
	strings: true,
};

/** CSS block comments only (no single-line comments). */
const CSS_ONLY: CommentDef = {
	single: [],
	multi: { opener: [SLASH, STAR], closer: [STAR, SLASH], nestable: false },
	strings: false,
};

/** SQL: '--' single-line and block comments. */
const SQL_STYLE: CommentDef = {
	single: [[DASH, DASH]],
	multi: { opener: [SLASH, STAR], closer: [STAR, SLASH], nestable: false },
	strings: false,
};

/** HTML block comments only (angle-bracket style). */
const HTML_STYLE: CommentDef = {
	single: [],
	multi: { opener: [LT, BANG, DASH, DASH], closer: [DASH, DASH, GT], nestable: false },
	strings: false,
};

/** '//' single-line comments only. Used by Zig. */
const SLASH_ONLY: CommentDef = {
	single: [[SLASH, SLASH]],
	multi: null,
	strings: true,
};

/** Lua: '--' single-line and '--[[ ]]' block comments. */
const LUA_STYLE: CommentDef = {
	single: [[DASH, DASH]],
	multi: {
		opener: [DASH, DASH, BRACKET_OPEN, BRACKET_OPEN],
		closer: [BRACKET_CLOSE, BRACKET_CLOSE],
		nestable: false,
	},
	strings: true,
};

/** Haskell: '--' single-line and nestable '{- -}' comments. Quotes also appear in identifiers (`x'`). */
const HASKELL_STYLE: CommentDef = {
	single: [[DASH, DASH]],
	multi: { opener: [BRACE_OPEN, DASH], closer: [DASH, BRACE_CLOSE], nestable: true },
	strings: false,
};

/** F#: '//' single-line and nestable '(* *)' comments. */
const FSHARP_STYLE: CommentDef = {
	single: [[SLASH, SLASH]],
	multi: { opener: [PAREN_OPEN, STAR], closer: [STAR, PAREN_CLOSE], nestable: true },
	strings: true,
};

/** PowerShell: '#' single-line and '<# #>' block comments. */
const POWERSHELL_STYLE: CommentDef = {
	single: [[HASH]],
	multi: { opener: [LT, HASH], closer: [HASH, GT], nestable: false },
	strings: false,
};

/** Julia: '#' single-line and nestable '#= =#' comments. */
const JULIA_STYLE: CommentDef = {
	single: [[HASH]],
	multi: { opener: [HASH, EQUALS], closer: [EQUALS, HASH], nestable: true },
	strings: false,
};

/** Clojure: ';' single-line comments. */
const SEMICOLON_ONLY: CommentDef = {
	single: [[SEMICOLON]],
	multi: null,
	strings: false,
};

/** Visual Basic: apostrophe single-line comments. */
const VB_STYLE: CommentDef = {
	single: [[QUOTE]],
	multi: null,
	strings: false,
};

/**
 * Map file extensions to language definitions (name + comment syntax).
 */
export const LANGUAGE_MAP: Record<string, LanguageDef> = {
	'.ts': { name: 'TypeScript', comments: C_STYLE },
	'.tsx': { name: 'TypeScript', comments: C_STYLE },
	'.mts': { name: 'TypeScript', comments: C_STYLE },
	'.cts': { name: 'TypeScript', comments: C_STYLE },
	'.js': { name: 'JavaScript', comments: C_STYLE },
	'.jsx': { name: 'JavaScript', comments: C_STYLE },
	'.mjs': { name: 'JavaScript', comments: C_STYLE },
	'.cjs': { name: 'JavaScript', comments: C_STYLE },
	'.py': { name: 'Python', comments: HASH_ONLY },
	'.pyw': { name: 'Python', comments: HASH_ONLY },
	'.go': { name: 'Go', comments: C_STYLE },
	'.rs': { name: 'Rust', comments: C_STYLE_NESTABLE },
	'.java': { name: 'Java', comments: C_STYLE },
	'.kt': { name: 'Kotlin', comments: C_STYLE_NESTABLE },
	'.kts': { name: 'Kotlin', comments: C_STYLE_NESTABLE },
	'.scala': { name: 'Scala', comments: C_STYLE_NESTABLE },
	'.c': { name: 'C', comments: C_STYLE },
	'.cpp': { name: 'C++', comments: C_STYLE },
	'.cc': { name: 'C++', comments: C_STYLE },
	'.cxx': { name: 'C++', comments: C_STYLE },
	'.h': { name: 'C/C++', comments: C_STYLE },
	'.hpp': { name: 'C++', comments: C_STYLE },
	'.hh': { name: 'C++', comments: C_STYLE },
	'.hxx': { name: 'C++', comments: C_STYLE },
	'.m': { name: 'Objective-C', comments: C_STYLE },
	'.mm': { name: 'Objective-C', comments: C_STYLE },
	'.cs': { name: 'C#', comments: C_STYLE },
	'.rb': { name: 'Ruby', comments: HASH_ONLY },
	'.php': { name: 'PHP', comments: HASH_AND_C },
	'.swift': { name: 'Swift', comments: C_STYLE_NESTABLE },
	'.dart': { name: 'Dart', comments: C_STYLE_NESTABLE },
	'.zig': { name: 'Zig', comments: SLASH_ONLY },
	'.lua': { name: 'Lua', comments: LUA_STYLE },
	'.ex': { name: 'Elixir', comments: HASH_ONLY },
	'.exs': { name: 'Elixir', comments: HASH_ONLY },
	'.hs': { name: 'Haskell', comments: HASKELL_STYLE },
	'.fs': { name: 'F#', comments: FSHARP_STYLE },
	'.vb': { name: 'Visual Basic', comments: VB_STYLE },
	'.clj': { name: 'Clojure', comments: SEMICOLON_ONLY },
	'.jl': { name: 'Julia', comments: JULIA_STYLE },
	'.r': { name: 'R', comments: HASH_ONLY },
	'.R': { name: 'R', comments: HASH_ONLY },
	'.groovy': { name: 'Groovy', comments: C_STYLE },
	'.gradle': { name: 'Groovy', comments: C_STYLE },
	'.sol': { name: 'Solidity', comments: C_STYLE },
	'.vue': { name: 'Vue' },
	'.svelte': { name: 'Svelte' },
	'.astro': { name: 'Astro' },
	'.css': { name: 'CSS', comments: CSS_ONLY },
	'.scss': { name: 'SCSS', comments: C_STYLE },
	'.sass': { name: 'Sass', comments: SASS_STYLE },
	'.less': { name: 'Less', comments: C_STYLE },
	'.html': { name: 'HTML', comments: HTML_STYLE },
	'.htm': { name: 'HTML', comments: HTML_STYLE },
	'.sql': { name: 'SQL', comments: SQL_STYLE },
	'.graphql': { name: 'GraphQL', comments: HASH_ONLY },
	'.proto': { name: 'Protocol Buffers', comments: C_STYLE },
	'.tf': { name: 'Terraform', comments: HASH_AND_C },
	'.sh': { name: 'Shell', comments: HASH_ONLY },
	'.bash': { name: 'Shell', comments: HASH_ONLY },
	'.zsh': { name: 'Shell', comments: HASH_ONLY },
	'.ps1': { name: 'PowerShell', comments: POWERSHELL_STYLE },
};

/**
 * Source file extensions considered for LOC counting.
 * Derived from LANGUAGE_MAP to avoid drift between accepted extensions and language labels.
 */
export const SOURCE_EXTENSIONS = new Set(Object.keys(LANGUAGE_MAP));

export const DEFAULT_EXCLUDES = ['node_modules', '.git', 'dist', 'out', 'build', '.vscode', 'coverage'];
export const TOP_FILES_LIMIT = 10;

// Notes:
// - `DEFAULT_EXCLUDES` is applied before `.gitignore` rules for a fast common-case skip.
