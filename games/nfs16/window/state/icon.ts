/** Picture bytes from the game executable: PNG when they say so, else `.ico`. */
export function iconMime(bytes: Uint8Array): string {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return png.every((b, i) => bytes[i] === b) ? "image/png" : "image/x-icon";
}
