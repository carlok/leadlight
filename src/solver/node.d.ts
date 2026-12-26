// The few Node APIs the command line and tests use, so @types/node is not a dependency.
declare module 'node:fs' {
  export function readFileSync(path: URL, encoding: 'utf8'): string;
  export function writeFileSync(path: URL | string, data: string | Uint8Array): void;
  export function mkdirSync(path: URL | string, options?: { recursive?: boolean }): void;
}
declare const process: { argv: string[]; exitCode?: number; env: Record<string, string | undefined> };
interface ImportMeta { readonly url: string }
