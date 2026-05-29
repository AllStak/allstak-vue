/**
 * AllStak for Vue 3.
 *
 * Public surface:
 *   - `init`              — bootstrap (delegates to @allstak/js with Vue tagging)
 *   - `AllStakPlugin`     — `app.use(AllStakPlugin, { apiKey, ... })`
 *   - `useAllStak`        — composition API access to the client
 *   - `useAllStakUser`    — set/clear user from inside a setup()
 *   - `useAllStakSpan`    — open a manual span within a setup
 *   - `useAllStakRouter`  — instrument vue-router (route change → span)
 *   - `AllStakErrorBoundary` — re-throwing error boundary component
 *   - `createTracingMixins` / `installComponentTracing` — component-render spans
 *   - re-exports          — every top-level @allstak/js export
 */

export { init } from './init';
export { AllStakPlugin } from './plugin';
export type { AllStakVueOptions } from './plugin';
export {
  useAllStak,
  useAllStakUser,
  useAllStakSpan,
} from './composables';
export { useAllStakRouter, installRouterInstrumentation } from './router';
export { AllStakErrorBoundary } from './error-boundary';
export {
  createTracingMixins,
  installComponentTracing,
} from './tracing-mixin';
export type {
  ComponentTracingOptions,
  TracingOperation,
} from './tracing-mixin';

// Mirror the @allstak/js public surface so consumers can pull the entire
// observability API from a single namespaced import.
export {
  AllStak,
  Scope,
  Session,
  SessionTracker,
  Span,
  WebVitalsModule,
  isWebVitalsSupported,
  defineIntegration,
  dedupeIntegration,
  consoleIntegration,
  httpClientIntegration,
  databaseIntegration,
  eventFiltersIntegration,
  inboundFiltersIntegration,
} from '@allstak/js';

export type {
  AllStakConfig,
  AllStakIntegration,
  Breadcrumb,
  ErrorEvent,
  ErrorEventProcessor,
  LogEvent,
  LogLevel,
  HttpRequestItem,
  HeartbeatOptions,
  SpanData,
  SpanOptions,
  SpanProcessor,
  TracesSampler,
  SamplingContext,
  WebVitalsContext,
  DbQueryItem,
  SessionStatus,
} from '@allstak/js';

export const SDK_NAME = 'allstak-vue';
declare const __ALLSTAK_VUE_VERSION__: string;
export const SDK_VERSION = __ALLSTAK_VUE_VERSION__;
