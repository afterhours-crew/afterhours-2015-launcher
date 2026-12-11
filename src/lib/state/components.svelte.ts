// The updates of each game's components (its server) on their own: looked
// for in the background as the launcher's own updates are, and carried out
// when the player starts one from Downloads or a game's hub (or by
// themselves, with updates on Automatic). What a component is and how it is
// fetched is the game's (GameModule.components); the steps are in
// componentflow.ts.

import { inTauri } from "$lib/api/tauri";
import type { GameComponent, GameModule } from "$lib/games/module";
import { IDLE, runUpdate, type ComponentState } from "./componentflow";
import { launcher } from "./launcher.svelte";
import { previewFlag, sampleMode } from "./preview";
import { CHECK_INTERVAL_MS, FIRST_CHECK_DELAY_MS, backgroundChecks } from "./updates";

/** A component's key in the store: its game and its id. */
export function componentKey(game: string, component: string): string {
  return `${game}:${component}`;
}

function text(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

/**
 * `?sample&update` in the browser preview: a component that finds a made-up
 * newer release and takes a few seconds to "download" it, so Downloads and a
 * game's hub can be looked at with an update on offer and under way.
 */
function simulated(component: GameComponent): GameComponent {
  // `&missing`: nothing installed yet, as before a game's setup.
  let version: string | null = previewFlag("missing") ? null : (component.version() ?? "v0.5.0");
  const next = "v0.5.1";
  return {
    id: component.id,
    version: () => version,
    check: async () => ({
      in_use: version,
      updatable: true,
      latest:
        version === next
          ? null
          : {
              tag: next,
              title: `Sample release ${next}`,
              notes: "## Fixed\n\n- **Rivals stay on the road.** A made-up note for the preview.",
              url: "https://github.com/afterhours-crew/afterhours-2015-launcher/releases",
              published_utc: "2026-12-10T12:00:00Z",
            },
    }),
    download: (_tag, onProgress) =>
      new Promise((resolve) => {
        const total = 11.3 * 1_048_576;
        let done = 0;
        const timer = setInterval(() => {
          done = Math.min(total, done + total / 30);
          onProgress(done, total);
          if (done >= total) {
            clearInterval(timer);
            resolve();
          }
        }, 150);
      }),
    activate: async () => {
      await new Promise((resolve) => setTimeout(resolve, 900));
      version = next;
    },
    revert: async () => {},
  };
}

export class Components {
  states = $state<Record<string, ComponentState>>({});
  private games: readonly GameModule[] = [];
  private pretend = new Map<string, GameComponent>();
  private busy = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private started = false;

  /** The games whose components are looked after (main.ts, from the registry). */
  use(games: readonly GameModule[]): void {
    this.games = games;
  }

  /** Where the update of `component` of `game` is. */
  state(game: string, component: string): ComponentState {
    return this.states[componentKey(game, component)] ?? IDLE;
  }

  private find(game: string, component: string): [GameModule, GameComponent] | null {
    const owner = this.games.find((g) => g.id === game);
    const found = owner?.components?.find((c) => c.id === component);
    if (!owner || !found) return null;
    if (!inTauri && sampleMode && previewFlag("update")) {
      const key = componentKey(game, component);
      if (!this.pretend.has(key)) this.pretend.set(key, simulated(found));
      return [owner, this.pretend.get(key)!];
    }
    return [owner, found];
  }

  /** Begin background checks; called once the window has loaded. */
  start(): void {
    if (this.started) return;
    this.started = true;
    const preview = !inTauri && sampleMode && previewFlag("update");
    if (!inTauri && !preview) return;
    // After the launcher's own first check, so the two do not start together.
    this.schedule(preview ? 600 : FIRST_CHECK_DELAY_MS + 4_000);
  }

  private schedule(ms: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.background(), ms);
  }

  private async background(): Promise<void> {
    if (backgroundChecks(launcher.settings.updates.mode)) await this.checkAll(false);
    else await this.checkMissing();
    this.schedule(CHECK_INTERVAL_MS);
  }

  /** A component that is not installed is looked for even with updates Off:
   *  its game cannot be played without it. */
  private async checkMissing(): Promise<void> {
    for (const game of this.games) {
      for (const component of game.components ?? []) {
        if (game.added && component.version() === null) {
          await this.check(game.id, component.id, false);
        }
      }
    }
  }

  /** Look for updates of every component that can have some. */
  async checkAll(manual: boolean): Promise<void> {
    for (const game of this.games) {
      for (const component of game.components ?? []) {
        await this.check(game.id, component.id, manual);
      }
    }
  }

  /** Look for an update of one component. Errors are shown only when `manual`. */
  async check(game: string, component: string, manual: boolean): Promise<void> {
    const key = componentKey(game, component);
    const found = this.find(game, component);
    if (!found?.[1].check || this.busy.has(key)) return;
    // An update that waits with its download keeps waiting.
    if (this.state(game, component).phase === "waiting") return;
    this.busy.add(key);
    if (manual) this.states[key] = { ...IDLE, phase: "checking" };
    try {
      const result = await found[1].check();
      const missing = result.in_use === null;
      this.states[key] = result.latest
        ? { ...IDLE, phase: "available", latest: result.latest, missing }
        : missing
          ? {
              ...IDLE,
              phase: "error",
              missing,
              message: "No release of it can be downloaded yet. Try again later.",
            }
          : IDLE;
    } catch (e) {
      // Offline, or the host is unreachable: quiet unless asked, or unless
      // nothing is installed, which the player has to know.
      const missing = found[1].version() === null;
      this.states[key] =
        manual || missing
          ? { ...IDLE, phase: "error", missing, message: `Could not look for it: ${text(e)}` }
          : IDLE;
    } finally {
      this.busy.delete(key);
    }
    if (
      this.states[key]?.phase === "available" &&
      launcher.settings.updates.mode === "auto" &&
      !manual &&
      !this.states[key]?.missing
    ) {
      await this.update(game, component);
    }
  }

  /**
   * Download and install the release on offer: the steps of componentflow.ts,
   * with what the game provides. An update that had to wait is tried again
   * with its download kept.
   */
  async update(game: string, component: string): Promise<void> {
    const key = componentKey(game, component);
    const found = this.find(game, component);
    const state = this.state(game, component);
    const release = state.latest;
    if (!found || !release || this.busy.has(key)) return;
    const [owner, part] = found;
    const { download, activate, revert } = part;
    if (!download || !activate || !revert) return;
    this.busy.add(key);
    const hooks = owner.updates;
    try {
      await runUpdate({
        release,
        from: part.version(),
        downloaded: state.downloaded,
        download: (onProgress) => download(release.tag, onProgress),
        prepare: () =>
          hooks?.prepare?.(component) ?? hooks?.gate() ?? Promise.resolve({ allowed: true }),
        // Saves there are to copy only once the game has been set up.
        backup: (from, to) =>
          hooks && owner.added ? hooks.backup(from, to) : Promise.resolve(null),
        activate: () => activate(release.tag),
        settle: () => hooks?.settle?.(component) ?? Promise.resolve(null),
        revert: () => revert(),
        report: (next) => (this.states[key] = next),
      });
    } finally {
      this.busy.delete(key);
    }
  }
}

export const components = new Components();
