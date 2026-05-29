import { AllStak } from '@allstak/js';
import type { Span } from '@allstak/js';
import type { Router } from 'vue-router';

/**
 * Marker set on a router instance once its navigation guards are installed,
 * so manual and automatic instrumentation can't both register guards on the
 * same router. Shared with the plugin's auto-install path.
 */
const ROUTER_INSTRUMENTED = '__allstak_router_instrumented__';

/**
 * Instrument vue-router so every route change opens a navigation span +
 * a breadcrumb.
 *
 * As of v0.2.0 the {@link AllStakPlugin} calls this automatically when it
 * can resolve a router (default-on, see `autoInstrumentRouter`), so most
 * apps no longer need to call it by hand. It remains exported for apps that
 * opt out of auto-instrumentation or want to wire a router the plugin can't
 * reach. Calling it more than once on the same router is a safe no-op.
 *
 *   import { createRouter } from 'vue-router';
 *   import { installRouterInstrumentation } from '@allstak/vue';
 *
 *   const router = createRouter({ ... });
 *   installRouterInstrumentation(router);
 *
 * Or composition-API style:
 *
 *   const router = useRouter();
 *   useAllStakRouter(router);
 */
export function installRouterInstrumentation(router: Router) {
  // Idempotency guard: never double-register navigation guards on a router
  // that is already instrumented (manually or by the plugin's auto path).
  const marked = router as Router & { [ROUTER_INSTRUMENTED]?: boolean };
  if (marked[ROUTER_INSTRUMENTED]) return;
  marked[ROUTER_INSTRUMENTED] = true;

  let activeNavSpan: Span | null = null;

  router.beforeEach((to, from) => {
    try {
      AllStak.addBreadcrumb({
        type: 'navigation',
        message: `${String(from.fullPath)} → ${String(to.fullPath)}`,
        level: 'info',
        data: {
          name: String(to.name ?? ''),
          fullPath: to.fullPath,
          params: to.params,
          query: to.query,
        },
      });

      activeNavSpan = AllStak.startSpan('navigation', {
        description: String(to.fullPath),
        attributes: {
          'allstak.origin': 'auto.navigation.vue',
          'route.name': String(to.name ?? ''),
          'route.path': to.path,
        },
      });
    } catch {
      // ignore — never block navigation on observability errors
    }
  });

  router.afterEach(() => {
    try {
      activeNavSpan?.finish('ok');
    } catch {
      // ignore
    } finally {
      activeNavSpan = null;
    }
  });

  router.onError((err) => {
    try {
      activeNavSpan?.finish('error');
      AllStak.captureException(err instanceof Error ? err : new Error(String(err)), {
        framework: 'vue',
        source: 'vue-router',
      });
    } catch {
      // ignore
    } finally {
      activeNavSpan = null;
    }
  });
}

/** Composable-style alias for `installRouterInstrumentation`. */
export function useAllStakRouter(router: Router) {
  return installRouterInstrumentation(router);
}
