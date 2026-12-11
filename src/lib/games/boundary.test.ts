import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The rule game modules stand on (docs/GAME-MODULES.md): a game may import
// the shell, the shell never imports a game except through the registry,
// and one game never imports another. Checked from the files themselves, so
// a stray import fails here and not in a review.

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const REGISTRY = "src/lib/games/registry.ts";
const BACKEND = "src-tauri/src/games.rs";

function files(dir: string, kinds = /\.(ts|svelte)$/): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(join(root, path)).isDirectory()) return files(path, kinds);
    return kinds.test(name) ? [path] : [];
  });
}

/** Where each import of a file leads, as a path from the repository root; packages are left out. */
function imports(file: string): string[] {
  const text = readFileSync(join(root, file), "utf8");
  const found = [
    ...text.matchAll(/(?:from|import)\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']/g),
  ];
  return found.flatMap((match) => {
    const spec = (match[1] ?? match[2])!;
    if (spec.startsWith("$lib/")) return [join("src/lib", spec.slice(5)).split(sep).join("/")];
    if (!spec.startsWith(".")) return [];
    return [
      relative(root, resolve(root, dirname(file), spec))
        .split(sep)
        .join("/"),
    ];
  });
}

const listed: { id: string }[] = JSON.parse(
  readFileSync(join(root, "games/games.json"), "utf8"),
).games;
const enabled = listed.map((game) => game.id);
const folders = readdirSync(join(root, "games")).filter((name) =>
  statSync(join(root, "games", name)).isDirectory(),
);

describe("the boundary between the launcher and its games", () => {
  it("lists only games that have a folder with a window module", () => {
    expect(enabled.length).toBe(new Set(enabled).size);
    for (const id of enabled) {
      expect(id).toMatch(/^[a-z][a-z0-9]{1,31}$/);
      expect(folders).toContain(id);
      expect(() => statSync(join(root, "games", id, "window/index.ts"))).not.toThrow();
    }
  });

  it("names its games in the registry and nowhere else in the shell", () => {
    const registry = readFileSync(join(root, REGISTRY), "utf8");
    const named = [...registry.matchAll(/games\/([a-z0-9]+)\/window\/index/g)].map((m) => m[1]);
    // Stale after an edit of games/games.json: run `pnpm games`.
    expect(named).toEqual(enabled);

    const crossing = files("src").flatMap((file) =>
      file === REGISTRY
        ? []
        : imports(file)
            .filter((target) => target.startsWith("games/"))
            .map((target) => `${file} imports ${target}`),
    );
    expect(crossing).toEqual([]);
  });

  it("lets a game import the shell and itself, never another game", () => {
    const crossing = folders.flatMap((id) =>
      files(`games/${id}`).flatMap((file) =>
        imports(file)
          .filter((target) => !target.startsWith(`games/${id}/`) && !target.startsWith("src/"))
          .map((target) => `${file} imports ${target}`),
      ),
    );
    expect(crossing).toEqual([]);
  });

  it("keeps a game's name out of the shell's own files", () => {
    // The shell shows whatever the registry holds; a game's id in its code
    // means it has learned one by name.
    // The backend's core the same: only its generated list names games.
    const shell = [...files("src"), ...files("src-tauri/src", /\.rs$/), "src-tauri/build.rs"];
    const named = shell.flatMap((file) => {
      if (file === REGISTRY || file === BACKEND || file.endsWith(".test.ts")) return [];
      const text = readFileSync(join(root, file), "utf8");
      return folders
        .filter((id) => new RegExp(`\\b${id}\\b`, "i").test(text))
        .map((id) => `${file} names ${id}`);
    });
    expect(named).toEqual([]);
  });

  it("keeps native folder opening in the shared shell implementation", () => {
    const sources = [...files("src-tauri/src", /\.rs$/), ...files("games", /\.rs$/)];
    const bypasses = sources.filter(
      (file) =>
        file !== "src-tauri/src/folders.rs" &&
        /\bopen_path\s*\(|\breveal_item_in_dir\s*\(|explorer\.exe/i.test(
          readFileSync(join(root, file), "utf8"),
        ),
    );
    expect(bypasses).toEqual([]);
  });

  // The component API (docs/GAME-MODULES.md, specs/components): a game hands
  // its components to the launcher and never installs one itself.
  it("leaves a game's components to the launcher's component API", () => {
    const mechanism =
      /components::(check|download|activate|revert|adopt|details|take_over|store_dir|unzip|verify_signature|in_use|active)\b/;
    const backend = folders.flatMap((id) =>
      files(`games/${id}/backend`, /\.rs$/).flatMap((file) =>
        readFileSync(join(root, file), "utf8")
          // A game's tests may look into the store; its code may not.
          .split("#[cfg(test)]")[0]!
          .split("\n")
          .flatMap((line, at) =>
            mechanism.test(line) && !/^\s*\/\//.test(line)
              ? [`${file}:${at + 1}: ${line.trim()}`]
              : [],
          ),
      ),
    );
    // Only through crate::components::registry (register, its types, active).
    expect(backend).toEqual([]);

    const commands = folders.flatMap((id) =>
      files(`games/${id}`, /\.(ts|svelte|rs)$/).flatMap((file) =>
        /\bcomponent_(check|download|activate|revert|info|open_folder)\b|components_installed/.test(
          readFileSync(join(root, file), "utf8"),
        )
          ? [file]
          : [],
      ),
    );
    // No game defines or calls component commands of its own.
    expect(commands).toEqual([]);
  });
});
