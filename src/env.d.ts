/**
 * Minimal ambient typing for `import.meta.env` so the SDK compiles without a
 * hard dependency on Vite's client types. Consumer apps that use Vite get the
 * full `ImportMetaEnv` from `vite/client`; this declaration only needs to
 * cover the `DEV` flag the plugin reads, and is intentionally loose.
 */
interface ImportMetaEnv {
  readonly DEV?: boolean;
  readonly MODE?: string;
  readonly [key: string]: unknown;
}

interface ImportMeta {
  readonly env?: ImportMetaEnv;
}
