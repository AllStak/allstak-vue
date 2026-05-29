import { AllStak } from '@allstak/js';
import type { AllStakConfig } from '@allstak/js';

declare const __ALLSTAK_VUE_VERSION__: string;

/**
 * The core client instance returned by `AllStak.init`. `@allstak/js` does
 * not export the `AllStakClient` class by name, so we derive the type from
 * the value. This keeps the emitted declaration referential (no inlining of
 * the core class's private members, which would trip TS4094).
 */
export type AllStakClientInstance = ReturnType<typeof AllStak.init>;

/**
 * Initialize the AllStak SDK for a Vue 3 application.
 *
 * This is a thin shim over `AllStak.init` from `@allstak/js` that stamps
 * the wrapper identity (`sdkName`, `sdkVersion`) so the backend can tell
 * Vue traffic apart from plain JS traffic. Everything else — buffering,
 * sampling, session health, offline queue, PII scrubbing — is delegated
 * to the underlying core client.
 *
 * Call this once at app boot, BEFORE `app.use(AllStakPlugin)` if you want
 * the plugin to surface the same client instance.
 */
export function init(config: AllStakConfig): AllStakClientInstance {
  return AllStak.init({
    ...config,
    sdkName: config.sdkName ?? 'allstak-vue',
    sdkVersion: config.sdkVersion ?? __ALLSTAK_VUE_VERSION__,
  });
}
