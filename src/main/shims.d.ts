/** Minimal ambient types for the pieces of `semver` the main process uses. */
declare module 'semver' {
  export function valid(v: string): string | null;
  export function gt(a: string, b: string): boolean;
}
