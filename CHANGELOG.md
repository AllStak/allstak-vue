# Changelog

All notable changes to `@allstak/vue` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] — 2026-05-30

### Added

- **Automatic vue-router instrumentation.** `AllStakPlugin` now installs router
  navigation instrumentation on its own — no manual `installRouterInstrumentation`
  call required. The plugin resolves the router from the new `router` option or,
  failing that, from `app.config.globalProperties.$router` (set by
  `app.use(router)`), then wires navigation spans and breadcrumbs automatically.
  - On by default via the new `autoInstrumentRouter` option (`true`); set it to
    `false` to opt out and wire instrumentation by hand.
  - Safe no-op when vue-router isn't installed or no router can be resolved.
  - `installRouterInstrumentation` is now idempotent, so automatic and manual
    instrumentation of the same router never double-register navigation guards.
  - The manual `installRouterInstrumentation` / `useAllStakRouter` exports are
    unchanged and still available.

[0.2.0]: https://github.com/AllStak/allstak-vue/releases/tag/v0.2.0

## [0.1.0] — 2026-05-29

Initial release of the official AllStak SDK for Vue 3.

### Added

- `init(config)` — thin bootstrap over `@allstak/js` that stamps the wrapper
  identity (`sdkName: 'allstak-vue'`, `sdkVersion`) so backend ingest can
  distinguish Vue traffic. The SDK version is injected at build time from
  `package.json`, never hand-written.
- `AllStakPlugin` — `app.use(AllStakPlugin, { apiKey, … })` installer that:
  - hooks `app.config.errorHandler` to capture uncaught render/lifecycle
    errors with component name and lifecycle-hook context, preserving any
    previously registered handler;
  - optionally hooks `app.config.warnHandler` to record Vue warnings as
    breadcrumbs (`attachWarnHandler`, off by default);
  - optionally installs component-render performance tracing
    (`tracingOptions`);
  - provides the client via the `$allstak` injection key and
    `globalProperties.$allstak`.
- Composition API helpers: `useAllStak`, `useAllStakUser` (sets the user for
  the component lifetime and clears it on unmount), and `useAllStakSpan`
  (opens a span finished automatically on scope dispose).
- `installRouterInstrumentation` / `useAllStakRouter` — vue-router
  instrumentation that opens a navigation span per route change, records a
  navigation breadcrumb, finishes the span on completion, and captures
  router errors.
- `AllStakErrorBoundary` — error boundary component that reports subtree
  errors and re-throws by default (configurable via the `rethrow` prop) with
  an optional `fallback` slot.
- `createTracingMixins` / `installComponentTracing` — component-render
  performance tracing. Opens a `ui.vue.<operation>` span (described as
  `Vue <ComponentName>`) around the configured lifecycle phases of tracked
  components. Tracking is opt-in via `trackComponents` (`true` or a list of
  component names) and configurable lifecycle `hooks` (`mount`, `update`,
  `unmount`).
- Full re-export of the `@allstak/js` public surface so consumers can pull
  the entire observability API from a single namespaced import.
- Dual CJS/ESM builds with bundled type declarations.

[0.1.0]: https://github.com/AllStak/allstak-vue/releases/tag/v0.1.0
