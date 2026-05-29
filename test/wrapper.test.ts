/**
 * @allstak/vue wrapper tests.
 *
 * These exercise the Vue-side glue (init shim, plugin error handler,
 * router instrumentation, composables, component-tracing mixin) against a
 * fully in-memory fake of `@allstak/js`. No transport, no network, no
 * timers — every core call is recorded synchronously so assertions are
 * deterministic.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick } from 'vue';

// ---------------------------------------------------------------------------
// In-memory fake of @allstak/js. Records every call the wrapper makes so we
// can assert forwarding behaviour without a real transport.
//
// Everything the vi.mock factory needs lives inside vi.hoisted(), because
// vi.mock is hoisted above normal module-scope variables. The returned
// `calls` registry is a stable reference we read from in assertions.
// ---------------------------------------------------------------------------
interface FakeSpan {
  op: string;
  options: Record<string, unknown>;
  finished: Array<string | undefined>;
  finish: (status?: string) => void;
  setTag: (k: string, v: string) => FakeSpan;
  setMeasurement: (k: string, v: number) => FakeSpan;
  setData: (d: string) => FakeSpan;
  setDescription: (d: string) => FakeSpan;
}

interface Calls {
  init: Array<Record<string, unknown>>;
  captureException: Array<{ error: Error; context?: Record<string, unknown> }>;
  setUser: Array<{ id?: string; email?: string }>;
  addBreadcrumb: Array<Record<string, unknown>>;
  spans: FakeSpan[];
}

const { calls } = vi.hoisted(() => {
  const calls: Calls = {
    init: [],
    captureException: [],
    setUser: [],
    addBreadcrumb: [],
    spans: [],
  };
  return { calls };
});

vi.mock('@allstak/js', () => {
  function makeSpan(op: string, options: Record<string, unknown>): FakeSpan {
    return {
      op,
      options,
      finished: [],
      finish(status?: string) {
        this.finished.push(status);
      },
      setTag() {
        return this;
      },
      setMeasurement() {
        return this;
      },
      setData() {
        return this;
      },
      setDescription() {
        return this;
      },
    };
  }

  const fakeAllStak = {
    init(config: Record<string, unknown>) {
      calls.init.push(config);
      return fakeAllStak;
    },
    captureException(error: Error, context?: Record<string, unknown>) {
      calls.captureException.push({ error, context });
    },
    setUser(user: { id?: string; email?: string }) {
      calls.setUser.push(user);
      return fakeAllStak;
    },
    addBreadcrumb(crumb: Record<string, unknown>) {
      calls.addBreadcrumb.push(crumb);
    },
    startSpan(operation: string, options: Record<string, unknown> = {}) {
      const span = makeSpan(operation, options);
      calls.spans.push(span);
      return span;
    },
  };

  return {
    AllStak: fakeAllStak,
    // `Span` is imported as a type-only value in some wrapper modules; a stub
    // class is enough for the runtime import to resolve.
    Span: class {},
  };
});

// Import the wrapper modules AFTER the mock is registered.
import { init } from '../src/init';
import { AllStakPlugin } from '../src/plugin';
import { installRouterInstrumentation } from '../src/router';
import { useAllStakUser, useAllStakSpan } from '../src/composables';
import { createTracingMixins } from '../src/tracing-mixin';

beforeEach(() => {
  calls.init.length = 0;
  calls.captureException.length = 0;
  calls.setUser.length = 0;
  calls.addBreadcrumb.length = 0;
  calls.spans.length = 0;
});

describe('init', () => {
  it("stamps sdkName='allstak-vue' and a version into the core config", () => {
    init({ apiKey: 'ask_test' });
    expect(calls.init).toHaveLength(1);
    expect(calls.init[0].sdkName).toBe('allstak-vue');
    expect(typeof calls.init[0].sdkVersion).toBe('string');
    expect((calls.init[0].sdkVersion as string).length).toBeGreaterThan(0);
  });

  it('lets the caller override sdkName/sdkVersion', () => {
    init({ apiKey: 'ask_test', sdkName: 'custom', sdkVersion: '9.9.9' });
    expect(calls.init[0].sdkName).toBe('custom');
    expect(calls.init[0].sdkVersion).toBe('9.9.9');
  });
});

describe('AllStakPlugin error handler', () => {
  it('forwards uncaught component errors to captureException', async () => {
    const Boom = defineComponent({
      setup() {
        // Throw during render so Vue routes it through app.config.errorHandler.
        throw new Error('render-explode');
      },
      render() {
        return h('div');
      },
    });

    const app = createApp(Boom);
    app.use(AllStakPlugin, { apiKey: 'ask_test', skipInit: true });

    const root = document.createElement('div');
    expect(() => app.mount(root)).not.toThrow();
    await nextTick();

    expect(calls.captureException).toHaveLength(1);
    expect(calls.captureException[0].error).toBeInstanceOf(Error);
    expect(calls.captureException[0].error.message).toBe('render-explode');
    expect(calls.captureException[0].context?.framework).toBe('vue');

    app.unmount();
  });

  it('calls init when skipInit is not set', () => {
    const app = createApp(defineComponent({ render: () => h('div') }));
    app.use(AllStakPlugin, { apiKey: 'ask_test' });
    expect(calls.init).toHaveLength(1);
    expect(calls.init[0].sdkName).toBe('allstak-vue');
    app.mount(document.createElement('div'));
    app.unmount();
  });
});

describe('router instrumentation', () => {
  // Minimal vue-router shim: captures the registered guards so we can drive
  // them directly without standing up a real history/route tree.
  function makeFakeRouter() {
    const guards: {
      beforeEach?: (to: unknown, from: unknown) => void;
      afterEach?: () => void;
      onError?: (err: unknown) => void;
    } = {};
    return {
      beforeEach(fn: (to: unknown, from: unknown) => void) {
        guards.beforeEach = fn;
      },
      afterEach(fn: () => void) {
        guards.afterEach = fn;
      },
      onError(fn: (err: unknown) => void) {
        guards.onError = fn;
      },
      guards,
    };
  }

  it('opens a navigation span on beforeEach and finishes it on afterEach', () => {
    const router = makeFakeRouter();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    installRouterInstrumentation(router as any);

    router.guards.beforeEach?.(
      { fullPath: '/dashboard', path: '/dashboard', name: 'dashboard', params: {}, query: {} },
      { fullPath: '/', path: '/', name: 'home', params: {}, query: {} },
    );

    expect(calls.spans).toHaveLength(1);
    expect(calls.spans[0].op).toBe('navigation');
    expect(calls.spans[0].options.description).toBe('/dashboard');
    expect(calls.addBreadcrumb).toHaveLength(1);
    expect(calls.addBreadcrumb[0].type).toBe('navigation');

    router.guards.afterEach?.();
    expect(calls.spans[0].finished).toEqual(['ok']);
  });

  it('finishes the span with "error" and captures on router error', () => {
    const router = makeFakeRouter();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    installRouterInstrumentation(router as any);

    router.guards.beforeEach?.(
      { fullPath: '/x', path: '/x', name: 'x', params: {}, query: {} },
      { fullPath: '/', path: '/', name: 'home', params: {}, query: {} },
    );
    router.guards.onError?.(new Error('nav-failed'));

    expect(calls.spans[0].finished).toEqual(['error']);
    expect(calls.captureException).toHaveLength(1);
    expect(calls.captureException[0].error.message).toBe('nav-failed');
  });
});

describe('AllStakPlugin auto router instrumentation', () => {
  // A fake router that records guard registration the same way a real
  // vue-router instance exposes beforeEach/afterEach/onError.
  function makeFakeRouter() {
    const registered = { beforeEach: 0, afterEach: 0, onError: 0 };
    const guards: {
      beforeEach?: (to: unknown, from: unknown) => void;
      afterEach?: () => void;
      onError?: (err: unknown) => void;
    } = {};
    return {
      beforeEach(fn: (to: unknown, from: unknown) => void) {
        registered.beforeEach += 1;
        guards.beforeEach = fn;
      },
      afterEach(fn: () => void) {
        registered.afterEach += 1;
        guards.afterEach = fn;
      },
      onError(fn: (err: unknown) => void) {
        registered.onError += 1;
        guards.onError = fn;
      },
      registered,
      guards,
    };
  }

  it('auto-instruments a router passed via the `router` option', () => {
    const router = makeFakeRouter();
    const app = createApp(defineComponent({ render: () => h('div') }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app.use(AllStakPlugin, { apiKey: 'ask_test', skipInit: true, router: router as any });

    expect(router.registered.beforeEach).toBe(1);

    // The auto-installed guard produces navigation spans + breadcrumbs.
    router.guards.beforeEach?.(
      { fullPath: '/auto', path: '/auto', name: 'auto', params: {}, query: {} },
      { fullPath: '/', path: '/', name: 'home', params: {}, query: {} },
    );
    expect(calls.spans).toHaveLength(1);
    expect(calls.spans[0].op).toBe('navigation');
    expect(calls.addBreadcrumb[0].type).toBe('navigation');

    app.mount(document.createElement('div'));
    app.unmount();
  });

  it('auto-instruments the router exposed on globalProperties.$router', () => {
    const router = makeFakeRouter();
    const app = createApp(defineComponent({ render: () => h('div') }));
    // Simulate `app.use(router)` having run before our plugin.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app.config.globalProperties.$router = router as any;
    app.use(AllStakPlugin, { apiKey: 'ask_test', skipInit: true });

    expect(router.registered.beforeEach).toBe(1);
    app.mount(document.createElement('div'));
    app.unmount();
  });

  it('prefers the explicit `router` option over globalProperties.$router', () => {
    const optionRouter = makeFakeRouter();
    const globalRouter = makeFakeRouter();
    const app = createApp(defineComponent({ render: () => h('div') }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app.config.globalProperties.$router = globalRouter as any;
    app.use(AllStakPlugin, {
      apiKey: 'ask_test',
      skipInit: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router: optionRouter as any,
    });

    expect(optionRouter.registered.beforeEach).toBe(1);
    expect(globalRouter.registered.beforeEach).toBe(0);
    app.mount(document.createElement('div'));
    app.unmount();
  });

  it('does not register guards when autoInstrumentRouter is false', () => {
    const router = makeFakeRouter();
    const app = createApp(defineComponent({ render: () => h('div') }));
    app.use(AllStakPlugin, {
      apiKey: 'ask_test',
      skipInit: true,
      autoInstrumentRouter: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router: router as any,
    });

    expect(router.registered.beforeEach).toBe(0);
    app.mount(document.createElement('div'));
    app.unmount();
  });

  it('is a safe no-op when no router can be resolved', () => {
    const app = createApp(defineComponent({ render: () => h('div') }));
    expect(() =>
      app.use(AllStakPlugin, { apiKey: 'ask_test', skipInit: true }),
    ).not.toThrow();
    app.mount(document.createElement('div'));
    app.unmount();
    expect(calls.spans).toHaveLength(0);
  });

  it('does not double-instrument a router reached via option and globals', () => {
    const router = makeFakeRouter();
    const app = createApp(defineComponent({ render: () => h('div') }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app.config.globalProperties.$router = router as any;
    app.use(AllStakPlugin, {
      apiKey: 'ask_test',
      skipInit: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      router: router as any,
    });

    // Single registration even though the router is reachable twice.
    expect(router.registered.beforeEach).toBe(1);

    // A subsequent manual call on the same router is also a no-op.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    installRouterInstrumentation(router as any);
    expect(router.registered.beforeEach).toBe(1);
    app.mount(document.createElement('div'));
    app.unmount();
  });
});

describe('useAllStakUser composable', () => {
  it('sets the user on mount and clears it (setUser({})) on unmount', async () => {
    const Comp = defineComponent({
      setup() {
        useAllStakUser({ id: 'u-1', email: 'u1@example.com' });
        return () => h('div');
      },
    });

    const app = createApp(Comp);
    app.mount(document.createElement('div'));
    await nextTick();

    expect(calls.setUser).toHaveLength(1);
    expect(calls.setUser[0]).toEqual({ id: 'u-1', email: 'u1@example.com' });

    app.unmount();
    await nextTick();

    expect(calls.setUser).toHaveLength(2);
    // Cleared via setUser({}) — there is no clearUser on the core client.
    expect(calls.setUser[1]).toEqual({});
  });
});

describe('useAllStakSpan composable', () => {
  it('opens a span with positional op and finishes it on unmount', async () => {
    const Comp = defineComponent({
      setup() {
        useAllStakSpan({ op: 'checkout.review', description: 'review-cart' });
        return () => h('div');
      },
    });

    const app = createApp(Comp);
    app.mount(document.createElement('div'));
    await nextTick();

    expect(calls.spans).toHaveLength(1);
    expect(calls.spans[0].op).toBe('checkout.review');
    expect(calls.spans[0].options.description).toBe('review-cart');

    app.unmount();
    await nextTick();
    expect(calls.spans[0].finished.length).toBe(1);
  });
});

describe('createTracingMixins', () => {
  it('opens a ui.vue.mount span around a tracked component mount', async () => {
    const Tracked = defineComponent({
      name: 'Tracked',
      render: () => h('div'),
    });

    const app = createApp(Tracked);
    app.mixin(createTracingMixins({ trackComponents: true, hooks: ['mount'] }));
    app.mount(document.createElement('div'));
    await nextTick();

    const mountSpan = calls.spans.find((s) => s.op === 'ui.vue.mount');
    expect(mountSpan).toBeDefined();
    expect(mountSpan?.options.description).toBe('Vue Tracked');
    // mounted hook finished it
    expect(mountSpan?.finished).toEqual(['ok']);

    app.unmount();
  });

  it('does not trace components outside the trackComponents allowlist', async () => {
    const A = defineComponent({ name: 'Alpha', render: () => h('div') });
    const app = createApp(A);
    app.mixin(createTracingMixins({ trackComponents: ['Beta'], hooks: ['mount'] }));
    app.mount(document.createElement('div'));
    await nextTick();

    expect(calls.spans.find((s) => s.op === 'ui.vue.mount')).toBeUndefined();
    app.unmount();
  });
});
