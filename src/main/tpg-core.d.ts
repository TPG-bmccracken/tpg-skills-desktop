/**
 * Ambient declaration for the shared JS core. `@tpg/core` is plain CommonJS with
 * no bundled types, so we type its barrel loosely here. The strong typing for the
 * app lives at the IPC boundary (see ../shared/api.ts), where core results are
 * mapped into the shared interfaces.
 */
declare module '@tpg/core' {
  export const api: any;
  export const installer: any;
  export const pack: any;
  export const manifest: any;
  export const archive: any;
  export const config: any;
  export const hash: any;
  export const paths: any;
  export const targets: any;
  export const args: any;
}
