import { AllStak } from '@allstak/js';
import type { Span } from '@allstak/js';
import type { Router } from 'vue-router';

/**
 * Instrument vue-router so every route change opens a navigation span +
 * a breadcrumb.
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
