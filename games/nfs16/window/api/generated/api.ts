// Generated from games/nfs16/schemas/api.schema.json by scripts/gen-types.mjs. Do not edit; run `pnpm types`.

/**
 * How to reach a session's API: `api.json` and `nfs-afterhours api --json`.
 */
export interface ApiRecord {
  /**
   * The session this API serves.
   */
  id: string;
  /**
   * Send as `Authorization: Bearer <token>` with every request. 64
   * lowercase hexadecimal characters, kept in the data directory's
   * `api-token` across sessions until that file is deleted.
   */
  token: string;
  /**
   * Base address, `http://127.0.0.1:<port>`; requests go to `<url>/v1/...`.
   */
  url: string;
  version: 1;
}
