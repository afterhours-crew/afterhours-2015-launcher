// A preview distribution of one game: the launcher with a candidate build of
// that game's server in place of the pinned one. Pure, so the layout is
// tested; scripts/preview-package.mjs and scripts/portable-zip.mjs use it.
import { join } from "node:path";
import { serverFile } from "./games.mjs";
import { sha256, SIDECAR_TARGET } from "./pin.mjs";
import { LAUNCHER_NAME, MARKER_NAME, serverLayout } from "./portable.mjs";

/** `repository` is the game's server repository (`owner/name`), from its pin. */
export function validatePreviewServer(info, bytes, repository) {
  if (
    info?.dirty_source !== false ||
    info.target !== SIDECAR_TARGET ||
    !/^[0-9a-f]{40}$/.test(info.revision ?? "") ||
    typeof info.release !== "string" ||
    info.release === "development" ||
    !info.release ||
    info.executable_sha256 !== sha256(bytes) ||
    info.source?.toLowerCase() !==
      `https://github.com/${repository}/tree/${info.revision}`.toLowerCase()
  ) {
    throw new Error(
      "Preview server needs a clean canonical package with matching target, source and executable hash.",
    );
  }
}

/**
 * The bundle configuration that takes game `id`'s server files from
 * `input` (the candidate, under the names the game gives them) in place of
 * the pinned ones.
 */
export function previewBundleConfig(input, id, server) {
  // Merge-patch removes the production paths of this game. Its release pin
  // and verified server remain intact; this explicit preview names its own
  // files.
  const resources = {};
  for (const name of [server.file, ...server.notices]) {
    resources[`binaries/${serverFile(id, name)}`] = null;
    resources[`${input}/${name}`] = serverFile(id, name);
  }
  return { bundle: { resources } };
}

// This uses the candidate input already checked by preview-package.mjs, never
// the release-pinned server. Revalidate the bytes at the final packaging edge.
export function previewPortableLayout({ root, exe, input, info, bytes, id, server, repository }) {
  validatePreviewServer(info, bytes, repository);
  return [
    { from: exe, to: LAUNCHER_NAME },
    { from: join(root, "packaging", "preview-portable.txt"), to: MARKER_NAME },
    { from: join(root, "LICENSE"), to: "LICENSE" },
    ...serverLayout({
      id,
      server,
      sha256: info.executable_sha256,
      from: (name) => join(input, name),
    }),
  ];
}
