# Architecture

Termetrix is one VS Code extension, organized by capability with Ports & Adapters boundaries. Size and LOC own their algorithms and application lifecycle. VS Code and Node adapters connect them to the editor and filesystem; the webview renders their public results.

## Ownership

```text
src/
  modules/
    size/
      api.ts
      contracts/
      application/       # execution, cache, filesystem traversal
      domain/            # metrics, completion rules, breakdown
    loc/
      api.ts
      contracts.ts
      application/       # execution, traversal, gitignore loading
      domain/            # line counting, languages, accumulation
  shared/            # ports, paths, numeric types, execution primitives
  adapters/
    node/                # filesystem and process diagnostics
    vscode/              # workspace roots, settings, commands, status bar, panel
    webview/
      protocol.ts        # message envelopes and public result types
      ui/                # Preact presentation and browser entry point
    presentation/        # browser-safe formatting shared by both presentations
  extension.ts           # activation and dependency composition
```

A change to LOC counting belongs in the LOC module. A change to cache acceptance belongs in Size. Editor events, panel lifetime and status bar rendering belong in the VS Code adapter. Small editor utilities, such as the terminal shortcut, stay simple adapter components.

`shared` contains technical primitives and contracts used across capabilities or adapters. It owns no metric policy, editor state or application configuration. Helpers used by one capability stay with that owner: the concurrency limiter belongs to Size's application engine, and bounded sorted insertion belongs to LOC's domain.

## Boundaries

- External consumers use a module's `api.ts` or public data contracts. They do not import its application or domain internals.
- Size and LOC do not import each other. Shared technical needs use shared primitives; the editor adapter composes the capabilities.
- Application code depends on its domain, public contracts and shared ports. Filesystem and logging implementations are injected.
- Domain code depends on its own domain/contracts and pure shared utilities. It does not depend on application lifecycle or I/O ports.
- Public data contracts have no implementation dependencies. The webview protocol reuses these serializable types without importing module services.
- UI code uses the webview protocol and browser-safe presentation helpers. Host adapters do not import UI implementation.

These rules concern dependencies, not execution placement: both scanning applications still run in the Node extension host. Pure path operations use `node:path`; filesystem I/O stays behind `FsPort`.

## Scan and presentation lifecycle

[SizeScanner](../src/modules/size/application/sizeScanner.ts) owns cancellable execution and the bounded cache. Totals and directory metrics are accepted together before completion observers run. Consumers request a public result or a computed breakdown; raw directory metrics stay inside the module.

[LOCScanner](../src/modules/loc/application/locScanner.ts) owns LOC execution and cancellation. Its caller controls when to request or cancel work. The shared [ScanRunner](../src/shared/runtime/scanRunner.ts) gives each execution an identity: cancelled or superseded work cannot publish a result or end a newer run.

The VS Code size adapter supplies workspace roots, automatic refresh triggers and throttled editor events. The panel controller publishes Size updates through the same completion subscription for manual and background scans, with the total and its breakdown in one message. Commands request scans; they do not publish a second copy of the result.

Panel state owns pending UI requests and preferred editor placement. Closing/resetting the panel or changing roots invalidates those requests. Closing the panel also cancels LOC, but not the size scan, which feeds the status bar too. VS Code restores the panel after a window reload, when its tab is shown; opening the panel before that replaces the empty tab, so only one panel exists. After a root change LOC is recounted only once the panel is visible. The webview reducer owns the displayed projection and local interaction state remains in its hooks.

Scan policy and product trade-offs are recorded in [decisions](decisions.md).

## Verification

`pnpm check:architecture` checks resolved source dependencies, including type imports, against the boundaries above and rejects cycles. It uses the installed TypeScript compiler's AST API. It runs in `pnpm test` and the prepublish checks.

`pnpm typecheck` covers the host, webview and tests. Tests exercise module behavior with injected filesystems, panel request lifetime, and the path from application completion through the panel controller to the UI reducer. A small VS Code stand-in supplies the events, disposal and plain data types that the adapters use, and tests replace the editor calls they expect; it does not replace smoke testing in the real editor.

The build keeps two runtime entry points: `src/extension.ts` produces `out/extension.js`, and `src/adapters/webview/ui/main.tsx` produces the assets under `out/webview/`.
