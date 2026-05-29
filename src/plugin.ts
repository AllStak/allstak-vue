import type { App, Plugin } from 'vue';
import { AllStak } from '@allstak/js';
import type { AllStakConfig } from '@allstak/js';
import type { Router } from 'vue-router';
import { init } from './init';
import { installComponentTracing } from './tracing-mixin';
import type { ComponentTracingOptions } from './tracing-mixin';
import { installRouterInstrumentation } from './router';

export interface AllStakVueOptions extends AllStakConfig {
  /**
   * Hook into `app.config.errorHandler` to capture every uncaught error
   * thrown from a render function or watcher. Default: `true`.
   *
   * Set to `false` if you have your own error handler and want to call
   * `AllStak.captureException` from it manually.
   */
  attachErrorHandler?: boolean;

  /**
   * Hook into `app.config.warnHandler` to capture every Vue warning as a
   * breadcrumb. Useful while you're stabilising — turn it off in prod
   * for noisy apps. Default: `false`.
   */
  attachWarnHandler?: boolean;

  /**
   * Skip calling `AllStak.init`. Pass this when you've already called
   * `init(...)` yourself (or imported a module that did) and just want
   * the plugin's Vue-side hooks. Default: `false`.
   */
  skipInit?: boolean;

  /**
   * Component-render performance tracing. When `trackComponents` is set
   * (to `true` or a list of component names), a span is opened around
   * each tracked component's lifecycle phase. Disabled by default.
   */
  tracingOptions?: ComponentTracingOptions;

  /**
   * Automatically instrument vue-router so every route change opens a
   * navigation span + breadcrumb — no manual `installRouterInstrumentation`
   * call required. Default: `true`.
   *
   * The plugin resolves the router from (in order):
   *   1. the explicit `router` option below, then
   *   2. `app.config.globalProperties.$router` (set by `app.use(router)`).
   *
   * When vue-router is not installed, no router is found, or you've already
   * instrumented the router yourself, this is a safe no-op. Set to `false`
   * to opt out entirely and wire the router instrumentation by hand.
   */
  autoInstrumentRouter?: boolean;

  /**
   * The vue-router instance to auto-instrument. Optional — when omitted the
   * plugin falls back to `app.config.globalProperties.$router`. Provide this
   * (or register the router with `app.use(router)` before
   * `app.use(AllStakPlugin)`) so navigation spans are captured automatically.
   */
  router?: Router;
}

/**
 * Resolve a vue-router instance and instrument it for navigation spans.
 *
 * Resolution order: the explicit `router` argument, then the router that
 * `app.use(router)` exposes on `app.config.globalProperties.$router`. When
 * neither yields a usable router (e.g. vue-router isn't installed) this is a
 * silent no-op. `installRouterInstrumentation` is itself idempotent, so it's
 * safe even if the same router is reached through more than one path or the
 * plugin is installed twice.
 */
function autoInstallRouter(app: App, explicit?: Router): void {
  try {
    const candidate =
      explicit ?? (app.config.globalProperties.$router as Router | undefined);

    // Must look like a vue-router instance (navigation-guard surface present).
    if (
      !candidate ||
      typeof (candidate as { beforeEach?: unknown }).beforeEach !== 'function'
    ) {
      return;
    }

    installRouterInstrumentation(candidate);
  } catch {
    // Never let observability wiring break app startup.
  }
}

/**
 * Vue 3 plugin.
 *
 *   import { createApp } from 'vue';
 *   import { AllStakPlugin } from '@allstak/vue';
 *   import { router } from './router';
 *   import App from './App.vue';
 *
 *   createApp(App)
 *     .use(router)            // register vue-router first, and …
 *     .use(AllStakPlugin, {   // … navigation spans are wired automatically.
 *       apiKey: import.meta.env.VITE_ALLSTAK_API_KEY,
 *       environment: import.meta.env.MODE,
 *       release: import.meta.env.VITE_APP_VERSION,
 *     })
 *     .mount('#app');
 *
 * If you install the plugin before the router (or want to be explicit),
 * pass it directly: `.use(AllStakPlugin, { apiKey, router })`.
 */
export const AllStakPlugin: Plugin = {
  install(app: App, options: AllStakVueOptions = {} as AllStakVueOptions) {
    const {
      attachErrorHandler = true,
      attachWarnHandler = false,
      skipInit = false,
      autoInstrumentRouter = true,
      tracingOptions,
      router,
      ...config
    } = options;

    if (!skipInit) {
      init(config);
    }

    if (tracingOptions) {
      installComponentTracing(app, tracingOptions);
    }

    if (autoInstrumentRouter) {
      autoInstallRouter(app, router);
    }

    if (attachErrorHandler) {
      const prev = app.config.errorHandler;
      app.config.errorHandler = (err, instance, info) => {
        try {
          AllStak.captureException(err instanceof Error ? err : new Error(String(err)), {
            framework: 'vue',
            componentName: (instance as { $options?: { name?: string } } | null)?.$options?.name,
            lifecycleHook: info,
          });
        } catch {
          // Never let our handler break the host's error path.
        }
        if (prev) prev(err, instance, info);
        else if (import.meta?.env?.DEV) {
          // Keep Vue's default dev console output when no prior handler.
          // eslint-disable-next-line no-console
          console.error(err);
        }
      };
    }

    if (attachWarnHandler) {
      const prev = app.config.warnHandler;
      app.config.warnHandler = (msg, instance, trace) => {
        try {
          AllStak.addBreadcrumb({
            type: 'vue.warn',
            message: msg,
            level: 'warning',
            data: {
              componentName: (instance as { $options?: { name?: string } } | null)?.$options?.name,
              trace,
            },
          });
        } catch {
          // ignore
        }
        if (prev) prev(msg, instance, trace);
      };
    }

    // Expose under both names so users can use either pattern:
    //   inject('$allstak')  → composition API
    //   this.$allstak       → options API
    app.provide('$allstak', AllStak);
    app.config.globalProperties.$allstak = AllStak;
  },
};
