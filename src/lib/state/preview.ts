// The browser preview's sample mode. `pnpm dev` opened with `?sample` in
// the address shows made-up records, so the screens can be looked at
// without a backend; a note in the corner says so. Each game brings its own
// sample records (games/<id>/window). Development builds only:
// `import.meta.env.DEV` is false in production builds.

import { inTauri } from "$lib/api/tauri";

/** A switch in the preview's address, such as `&noinstall`. */
export function previewFlag(name: string): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).has(name);
}

export const sampleMode = import.meta.env.DEV && !inTauri && previewFlag("sample");
