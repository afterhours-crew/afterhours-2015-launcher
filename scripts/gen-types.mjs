// Generates each game's games/<id>/window/api/generated/<name>.ts from its
// games/<id>/schemas/<name>.schema.json.
//
// A game's schemas describe the JSON its bundled server prints. A pin bump
// (scripts/server-pin.mjs bump) replaces them with the ones attached to the
// pinned server release; until the server publishes schemas, minimal copies
// are vendored there (the schemas' README.md). The generator is
// json-schema-to-typescript at the exact version in package.json, and the
// output is formatted with this repository's Prettier settings, so CI can
// regenerate and diff. Never edit the generated files.
//
//   node scripts/gen-types.mjs                 every listed game with schemas
//   node scripts/gen-types.mjs --game <id> [--schemas <dir>] [--out <dir>]
//                              one game, or other folders, to try a server branch's schemas
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "json-schema-to-typescript";
import * as prettier from "prettier";
import { readGames } from "./games.mjs";
import { schemasDir, typesDir } from "./lib/games.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const value = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : null;
};
const folder = (name) => (value(name) ? resolve(value(name)) : null);

async function generate(schemasDir, outDir, label) {
  const schemas = readdirSync(schemasDir)
    .filter((name) => name.endsWith(".schema.json"))
    .sort();
  if (schemas.length === 0) throw new Error(`${label} holds no *.schema.json files.`);

  mkdirSync(outDir, { recursive: true });
  const written = new Set();
  for (const file of schemas) {
    const stem = file.replace(/\.schema\.json$/, "");
    const schema = JSON.parse(readFileSync(join(schemasDir, file), "utf8"));
    const body = await compile(schema, schema.title ?? stem, {
      bannerComment: "",
      cwd: schemasDir,
      format: false,
      // Types list the fields the schema names; the server may add more.
      additionalProperties: false,
      declareExternallyReferenced: true,
      strictIndexSignatures: true,
      unknownAny: true,
    });
    const target = join(outDir, `${stem}.ts`);
    const text = [
      `// Generated from ${label}/${file} by scripts/gen-types.mjs. Do not edit; run \`pnpm types\`.`,
      "",
      body,
    ].join("\n");
    const options = (await prettier.resolveConfig(target)) ?? {};
    writeFileSync(target, await prettier.format(text, { ...options, filepath: target }));
    written.add(`${stem}.ts`);
  }
  for (const name of readdirSync(outDir)) {
    if (!written.has(name)) rmSync(join(outDir, name));
  }
  console.log(`wrote ${[...written].join(", ")} in ${outDir}`);
}

const only = value("--game");
if ((folder("--schemas") || folder("--out")) && !only) {
  throw new Error("Name the game with --game <id> when giving --schemas or --out.");
}
const games = readGames(root).filter((game) => !only || game.id === only);
if (only && games.length === 0) throw new Error(`${only} is not a listed game.`);
for (const game of games) {
  const schemas = folder("--schemas") ?? schemasDir(root, game.id);
  // A game without a server of its own has no schemas, and no types from them.
  if (!existsSync(schemas)) continue;
  await generate(schemas, folder("--out") ?? typesDir(root, game.id), `games/${game.id}/schemas`);
}
