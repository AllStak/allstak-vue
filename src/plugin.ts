import type { App, Plugin } from 'vue';
import { AllStak } from '@allstak/js';
import type { AllStakConfig } from '@allstak/js';
import { init } from './init';
import { installComponentTracing } from './tracing-mixin';
import type { ComponentTracingOptions } from './tracing-mixin';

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
}

/**
 * Vue 3 plugin.
 *
 *   import { createApp } from 'vue';
 *   import { AllStakPlugin } from '@allstak/vue';
 *   import App from './App.vue';
 *
 *   createApp(App)
 *     .use(AllStakPlugin, {
 *       apiKey: import.meta.env.VITE_ALLSTAK_API_KEY,
 *       environment: import.meta.env.MODE,
 *       release: import.meta.env.VITE_APP_VERSION,
 *     })
 *     .mount('#app');
 */
export const AllStakPlugin: Plugin = {
  install(app: App, options: AllStakVueOptions = {} as AllStakVueOptions) {
    const {
      attachErrorHandler = true,
      attachWarnHandler = false,
      skipInit = false,
      tracingOptions,
      ...config
    } = options;

    if (!skipInit) {
      init(config);
    }

    if (tracingOptions) {
      installComponentTracing(app, tracingOptions);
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
