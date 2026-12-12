# Termetrix Decisions (short)

Record only decisions that are easy to forget and expensive to rediscover during maintenance (bugfixes + dependency upgrades).

## Entry format (ADR-lite)

### <title>
- **Date**: YYYY-MM-DD
- **Why**: short rationale + trade-off
- **Revisit if**: what would change the decision
- **Code**: paths/symbols

## Decisions

### Scan limits exist and may yield “incomplete” results
- **Date**: 2026-02-14
- **Why**: bound worst-case traversal time/memory for large workspaces; surface partial results instead of hanging.
- **Revisit if**: we add persisted results or a background indexer.
- **Code**: `package.json` (settings defaults), `src/modules/size/application/scanDefaults.ts`, `src/adapters/vscode/support/configManager.ts`, `src/modules/size/application/engine/scanLimits.policy.ts`

### Progress events are throttled
- **Date**: 2026-02-14
- **Why**: progress can be very frequent; throttling reduces UI churn and message overhead.
- **Revisit if**: we change the progress channel (e.g. cheaper rendering or batching).
- **Code**: `src/adapters/vscode/support/constants.ts`, `src/adapters/vscode/sizeScan/controller/scanEventEmitter.ts`

### LOC scan runs with lower concurrency than size scan
- **Date**: 2026-02-14
- **Why**: LOC requires reading files; keep it less aggressive than size traversal to reduce IO pressure.
- **Revisit if**: we add adaptive concurrency or different IO strategy.
- **Code**: `src/modules/loc/application/locScanner.ts`, `src/modules/loc/application/scanLimits.ts`

### LOC comment filtering is intentionally best-effort
- **Date**: 2026-07-12
- **Why**: LOC is a fast project-level estimate, not language parsing. The shared counter recognizes common comment delimiters and accepts edge-case drift; for indented Sass it treats `#` as code and `//` opener lines as comments without modeling indentation-scoped comment bodies.
- **Revisit if**: users need source-accurate counts, Sass skew becomes material, or language-specific parsers are introduced.
- **Code**: `src/modules/loc/domain/locConfig.ts`, `src/modules/loc/domain/lineCounter.ts`

### Cancellation is best-effort; cancelled scans are not cached
- **Date**: 2026-02-14
- **Why**: avoid replacing last good values with partial/cancelled data; keep lifecycle stable.
- **Revisit if**: we want resumable scans or partial caching.
- **Code**: `src/shared/runtime/scanRunner.ts`, `src/modules/size/application/sizeScanner.ts`

### Cache keeps public scan results and bounded directory metrics together
- **Date**: 2026-07-12
- **Why**: totals and their directory metrics must share the same root key and eviction lifetime so the panel never combines data from different scans. The cache is capped at 10 roots; only the slim public result crosses the webview boundary.
- **Revisit if**: directory metrics become too large to retain for 10 roots or results are persisted outside the extension host.
- **Code**: `src/modules/size/application/cache/scanCache.ts`, `src/modules/size/application/cache/scanResultSanitizer.ts`, `src/adapters/vscode/sizeScan/projectSizeScanner.ts`

### Webview paths are treated as untrusted input (root containment enforced)
- **Date**: 2026-02-14
- **Why**: prevent the webview from requesting arbitrary filesystem paths outside the workspace root.
- **Revisit if**: we introduce workspace trust integration or a different message transport.
- **Code**: `src/adapters/vscode/metricsPanel/commands/panelTargetPath.ts`, `src/adapters/vscode/metricsPanel/commands/metricsPanelCommandUtils.ts`

### Webview uses strict CSP + nonce
- **Date**: 2026-02-14
- **Why**: reduce script/style injection surface; only allow bundled assets.
- **Revisit if**: webview needs external resources (should remain “no” by default).
- **Code**: `src/adapters/vscode/metricsPanel/view/metricsPanelHtml.ts`

### Traversal rules differ: size scan ignores `.gitignore`, LOC respects `.gitignore` at all levels
- **Date**: 2026-02-14
- **Why**: size aims to reflect disk usage; LOC aims to reflect code and skip ignored folders/files. Nested `.gitignore` files are loaded and merged with parent rules at each directory level.
- **Revisit if**: we unify traversal policy.
- **Code**: `src/modules/loc/application/filtering/gitignore.ts`, `src/modules/loc/application/engine/locEngine.ts`, `src/modules/loc/application/engine/locDirectoryScanner.ts`, `src/modules/size/application/engine/scanEngine.ts`

### Status bar favors low noise; panel owns “deep” interactions
- **Date**: 2026-02-14
- **Why**: status bar should be cheap to update and easy to read; details live in tooltip and metrics panel. A dedicated `$(sync)`/`$(sync~spin)` item provides refresh/cancel without opening the panel.
- **Revisit if**: we add more metrics (risk: clutter).
- **Code**: `src/adapters/vscode/statusBar/sizeScan/metricsItem.ts`, `src/adapters/vscode/statusBar/sizeScan/metricsStatusBarRenderer.ts`, `src/adapters/vscode/statusBar/sizeScan/scanRefreshItem.ts`

### Size breakdown rows are disjoint subtrees
- **Date**: 2026-12-12
- **Why**: rows add up to their parent, so "others" is a real remainder. Counting only the files directly inside each directory hid most of the size of build outputs and package stores, which spread over thousands of folders. A subfolder that holds most of its parent is replaced by its own parts, because repeating it explains nothing. Root files are listed only when they pass the same threshold as folders, to keep the focus on folders. Trade-off: when the size is really spread out, "others" stays large.
- **Revisit if**: the panel gets an expandable tree, which would make opening subfolders automatically unnecessary.
- **Code**: `src/modules/size/domain/sizeBreakdown/directoryParts.ts`, `src/modules/size/domain/sizeBreakdown/computeSizeBreakdown.ts`, thresholds in `src/modules/size/domain/sizeBreakdown/options.ts`

### Refresh always runs a full scan
- **Date**: 2026-03-02
- **Why**: `$(sync)` always runs the full scan (including per-directory metrics). The previous split between `scanSummary()` (panel closed) and `scan()` (panel open) was removed to simplify the lifecycle — the overhead of collecting directory metrics is acceptable and avoids a two-tier scan model. The startup scan also runs full.
- **Revisit if**: scan becomes expensive enough that a fast summary path is needed again (e.g. very large monorepos); at that point reintroduce `scanSummary()` with persistent breakdown caching.
- **Code**: `src/extension.ts` (`refreshScanCmd`, `runInitialScan`)

### Logging is quiet by default; verbose mode gates info/debug
- **Date**: 2026-02-14
- **Why**: avoid spamming the Output channel in normal usage; keep diagnostics available for troubleshooting.
- **Revisit if**: we introduce structured logging or telemetry (currently: none).
- **Code**: `src/adapters/vscode/support/logger.ts`, `src/adapters/vscode/support/configManager.ts`

### Capabilities own application state; adapters own presentation
- **Date**: 2026-09-08
- **Why**: Size and LOC have separate rules and public APIs. Their applications own execution and cancellation; Size also owns cached results and breakdown computation. Panel requests track their originating root and panel lifetime, while Size updates use one completion subscription for all scan triggers. This keeps editor integration out of scan tests and prevents obsolete requests from publishing into a new panel session.
- **Revisit if**: a capability requires independent persistence or the modules acquire application-level dependencies on each other.
- **Code**: [Architecture and boundary rules](architecture.md), `src/modules/size/api.ts`, `src/modules/loc/api.ts`, `src/shared/runtime/scanRunner.ts`, `src/adapters/vscode/metricsPanel/state/metricsPanelSessionState.ts`
