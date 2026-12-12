# Termetrix - TODO & Future Improvements

## 🔄 Migration Roadmap

### ESM Migration

**Context**: VS Code loads ESM extensions in the Node extension host since **1.100**, so our minimum version already supports it. The 1.129.0 milestone on [microsoft/vscode#130367](https://github.com/microsoft/vscode/issues/130367) is only where the issue was closed.

**Trade-off**: esbuild already ships the extension as a single file, so users would see no difference. This is a technical alignment only.

**Migration Checklist**:

- [ ] Update `package.json`: `"type": "commonjs"` → `"type": "module"`
- [ ] Build the extension with `format: 'esm'` in `esbuild.mjs`
- [ ] Build the unit tests as ESM in `esbuild.tests.mjs`, or emit `.cjs` files
- [ ] Try the extension in a real VS Code: unit tests use a stand-in for the `vscode` module
- [ ] Update CHANGELOG

---

## 🚀 Future Features

### Potential Enhancements

- [ ] .gitignore in size scan?
