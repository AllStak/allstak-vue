import { inject, onScopeDispose } from 'vue';
import { AllStak, Span } from '@allstak/js';
import type { SpanOptions } from '@allstak/js';

type AllStakNS = typeof AllStak;

/**
 * Access the AllStak client inside a `<script setup>` block.
 *
 *   import { useAllStak } from '@allstak/vue';
 *
 *   const allstak = useAllStak();
 *   allstak.captureException(new Error('boom'));
 */
export function useAllStak(): AllStakNS {
  // We try injection first (set up by AllStakPlugin) and fall back to the
  // singleton import. The fallback path lets users call composables in
  // tests or in setup() before the plugin has been installed.
  return inject<AllStakNS>('$allstak', AllStak);
}

/**
 * Set the active user for the duration of this component's lifetime,
 * automatically clearing it on unmount.
 *
 *   useAllStakUser({ id: currentUser.value.id, email: currentUser.value.email });
 *
 * The core client identifies users by `id` and/or `email` only. To clear
 * the user we call `setUser({})` (there is no dedicated clear method).
 */
export function useAllStakUser(user: {
  id?: string;
  email?: string;
} | null) {
  const allstak = useAllStak();
  if (user) {
    allstak.setUser(user);
    onScopeDispose(() => allstak.setUser({}));
  } else {
    allstak.setUser({});
  }
}

/**
 * Open a span and finish it when the component (or effect scope) tears
 * down. Mirrors the pattern of React's `useSpan`.
 *
 *   const span = useAllStakSpan({ op: 'checkout.flow', description: 'review → pay' });
 *   span.setTag('flow', 'web');
 */
export function useAllStakSpan(opts: SpanOptions): Span {
  const allstak = useAllStak();
  const span = allstak.startSpan(opts.op ?? 'custom', opts);
  onScopeDispose(() => {
    try {
      span.finish();
    } catch {
      // ignore — span may already be finished
    }
  });
  return span;
}
