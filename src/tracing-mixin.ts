import type { App, ComponentOptions } from 'vue';
import { AllStak, Span } from '@allstak/js';

/**
 * Component-lifecycle operations that can be traced. Each maps to a
 * before/after lifecycle-hook pair on the Vue component instance.
 */
export type TracingOperation = 'mount' | 'update' | 'unmount';

export interface ComponentTracingOptions {
  /**
   * Which components to trace.
   *   - `false` (default): trace nothing.
   *   - `true`: trace every component.
   *   - `string[]`: trace only components whose name is in the list.
   */
  trackComponents?: boolean | string[];

  /**
   * Which lifecycle operations to time. Default: `['mount']`.
   * A span is opened on the `before*` hook and finished on the matching
   * `*ed`/`*ted` hook.
   */
  hooks?: TracingOperation[];

  /**
   * Span operation prefix. Resulting spans use `ui.vue.<operation>`
   * (e.g. `ui.vue.mount`). Default: `'ui.vue'`.
   */
  opPrefix?: string;
}

const DEFAULT_HOOKS: TracingOperation[] = ['mount'];
const OP_PREFIX = 'ui.vue';

/** before → after hook names for each traced operation. */
const HOOK_PAIRS: Record<TracingOperation, [string, string]> = {
  mount: ['beforeMount', 'mounted'],
  update: ['beforeUpdate', 'updated'],
  unmount: ['beforeUnmount', 'unmounted'],
};

interface TracedInstance {
  $options?: { name?: string; __name?: string; _componentTag?: string };
  $?: { type?: { name?: string; __name?: string } };
}

function componentName(vm: TracedInstance): string {
  const opts = vm.$options ?? {};
  const internal = vm.$?.type ?? {};
  const name =
    opts.name ??
    opts.__name ??
    opts._componentTag ??
    internal.name ??
    internal.__name;
  return name ? String(name) : 'Anonymous Component';
}

function shouldTrack(name: string, trackComponents: boolean | string[]): boolean {
  if (trackComponents === true) return true;
  if (Array.isArray(trackComponents)) return trackComponents.includes(name);
  return false;
}

/**
 * Build a Vue mixin that opens a span around the configured lifecycle
 * phases of each tracked component. The span is named after the
 * component and tagged with the lifecycle operation, giving render-time
 * visibility comparable to a dedicated component profiler.
 *
 * Spans use operation `ui.vue.<operation>` and description
 * `Vue <ComponentName>`.
 */
export function createTracingMixins(
  options: ComponentTracingOptions = {},
): ComponentOptions {
  const trackComponents = options.trackComponents ?? false;
  const hooks = options.hooks ?? DEFAULT_HOOKS;
  const opPrefix = options.opPrefix ?? OP_PREFIX;

  const mixin: ComponentOptions = {};

  // Per-instance span registry, keyed by operation. We key on the
  // instance via a WeakMap-free closure-per-hook approach: each hook
  // stores its span on a private field on the instance.
  const SPAN_KEY = '__allstak_spans__';

  type SpanBag = Partial<Record<TracingOperation, Span>>;

  for (const op of hooks) {
    const pair = HOOK_PAIRS[op];
    if (!pair) continue;
    const [before, after] = pair;

    (mixin as Record<string, unknown>)[before] = function (this: TracedInstance) {
      const name = componentName(this);
      if (!shouldTrack(name, trackComponents)) return;
      try {
        const span = AllStak.startSpan(`${opPrefix}.${op}`, {
          op: `${opPrefix}.${op}`,
          description: `Vue ${name}`,
          attributes: {
            'allstak.origin': 'auto.ui.vue',
            'vue.component': name,
            'vue.operation': op,
          },
        });
        const self = this as unknown as Record<string, SpanBag | undefined>;
        const bag = (self[SPAN_KEY] ??= {});
        bag[op] = span;
      } catch {
        // Never let render-tracing break a component.
      }
    };

    (mixin as Record<string, unknown>)[after] = function (this: TracedInstance) {
      try {
        const self = this as unknown as Record<string, SpanBag | undefined>;
        const bag = self[SPAN_KEY];
        const span = bag?.[op];
        if (span) {
          span.finish('ok');
          delete bag[op];
        }
      } catch {
        // ignore
      }
    };
  }

  return mixin;
}

/**
 * Install component performance tracing on a Vue app via `app.mixin`.
 *
 *   import { createApp } from 'vue';
 *   import { installComponentTracing } from '@allstak/vue';
 *
 *   const app = createApp(App);
 *   installComponentTracing(app, { trackComponents: true });
 */
export function installComponentTracing(
  app: App,
  options: ComponentTracingOptions = {},
): void {
  // No-op when nothing is tracked, to avoid installing an empty mixin.
  const trackComponents = options.trackComponents ?? false;
  if (trackComponents === false) return;
  if (Array.isArray(trackComponents) && trackComponents.length === 0) return;
  app.mixin(createTracingMixins(options));
}
