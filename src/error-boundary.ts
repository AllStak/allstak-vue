import { defineComponent, onErrorCaptured, h } from 'vue';
import { AllStak } from '@allstak/js';

/**
 * A drop-in error boundary component that reports any error thrown in
 * its subtree to AllStak and then re-throws so the next boundary up the
 * tree (or the global handler) still sees it.
 *
 *   <AllStakErrorBoundary>
 *     <RiskyWidget />
 *   </AllStakErrorBoundary>
 *
 * Slots:
 *   default  — the wrapped subtree
 *   fallback — optional; if provided, rendered when the subtree throws.
 *              Receives `{ error }` as a slot prop.
 */
export const AllStakErrorBoundary = defineComponent({
  name: 'AllStakErrorBoundary',
  props: {
    /**
     * Re-throw the error after capturing. Default: `true`. Disable only
     * when this boundary should fully consume the error (i.e. you've
     * supplied a useful `fallback` slot).
     */
    rethrow: { type: Boolean, default: true },
  },
  setup(props, { slots }) {
    const state = { hasError: false, error: null as unknown };

    onErrorCaptured((err, instance, info) => {
      state.hasError = true;
      state.error = err;
      try {
        AllStak.captureException(err instanceof Error ? err : new Error(String(err)), {
          framework: 'vue',
          source: 'AllStakErrorBoundary',
          componentName: (instance as { $options?: { name?: string } } | null)?.$options?.name,
          lifecycleHook: info,
        });
      } catch {
        // ignore
      }
      // Returning `false` swallows the error here; returning anything
      // else (or nothing) lets it propagate. Honour `rethrow` prop.
      return props.rethrow;
    });

    return () => {
      if (state.hasError && slots.fallback) {
        return slots.fallback({ error: state.error });
      }
      return slots.default ? slots.default() : null;
    };
  },
});
