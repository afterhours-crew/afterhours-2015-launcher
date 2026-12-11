import { DiagnosticOperation } from "./operation";
import { record } from "$lib/state/diagnostics";
// Carries out the update rules in updates.ts: background checks, the Ask
// banner, automatic installs, waiting for sessions to end, and the save
// backup before a server change. Every check is bounded and fails quietly
// unless the user asked for it; nothing here ever blocks Play, except the
// few seconds of the install itself, when the app is about to close. What
// it knows of a game's server it asks the game (GameModule.updates).

import { checkForUpdate, inTauri, openUrl, type FoundUpdate } from "$lib/api/tauri";
import type { BackupReport, UpdateMode } from "$lib/api/types";
import type { GameModule } from "$lib/games/module";
import { launcher } from "./launcher.svelte";
import {
  CHECK_INTERVAL_MS,
  CHECK_TIMEOUT_MS,
  FIRST_CHECK_DELAY_MS,
  WAIT_RETRY_MS,
  backgroundChecks,
  candidateServers,
  downloadPage,
  effectiveMode,
  evaluateCandidate,
  firstRefusal,
  nextStep,
  type BundledGame,
  type Candidate,
  type Gate,
  type Offer,
  type ServerChange,
  type Step,
} from "./updates";

export type Phase =
  | "idle"
  | "checking"
  | "current"
  | "available"
  | "refused"
  | "waiting"
  | "downloading"
  | "installing"
  | "error";

function text(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

export class Updater {
  phase = $state<Phase>("idle");
  candidate = $state<Candidate | null>(null);
  offer = $state<Offer | null>(null);
  gate = $state<Gate | null>(null);
  step = $state<Step>("nothing");
  message = $state<string | null>(null);
  checkedAt = $state<Date | null>(null);
  progress = $state<{ downloaded: number; total: number | null } | null>(null);
  /** Each game's saves copied before its server changed, with the game's name. */
  backups = $state<{ name: string; report: BackupReport }[]>([]);
  /** Later: no banner for this candidate until the next check the user asks for. */
  dismissed = $state(false);
  /** A no-install copy opened the download page of this candidate. */
  opened = $state(false);

  private found: FoundUpdate | null = null;
  private downloaded = false;
  private wantInstall = false;
  private checkTimer: ReturnType<typeof setTimeout> | null = null;
  private waitTimer: ReturnType<typeof setTimeout> | null = null;
  private started = false;
  private games: readonly GameModule[] = [];

  /** The games this build bundles servers for (main.ts, from the registry). */
  use(games: readonly GameModule[]): void {
    this.games = games;
  }

  /**
   * The games whose server a launcher update changes: none any more. A
   * game's server is downloaded at its setup and updates on its own
   * (components.svelte.ts), so a launcher update never replaces one. The
   * server a release's latest.json names is for launchers from before that.
   */
  get bundled(): BundledGame[] {
    return [];
  }

  get busy(): boolean {
    return ["checking", "downloading", "installing"].includes(this.phase);
  }

  /**
   * Whether this copy can install updates. A copy from the no-install ZIP
   * cannot: it offers the new version's download page instead.
   */
  get canInstall(): boolean {
    return !(launcher.info?.updater.portable ?? false);
  }

  /** Play is held only while the installer is about to take over. */
  get holdsPlay(): boolean {
    return this.phase === "installing";
  }

  get bannerVisible(): boolean {
    return (
      this.step === "banner" ||
      this.step === "wait" ||
      this.phase === "downloading" ||
      this.phase === "installing" ||
      (this.wantInstall && this.phase === "error")
    );
  }

  /** Begin background checks; called once the window has loaded. */
  start(): void {
    if (this.started || !inTauri) return;
    this.started = true;
    this.scheduleCheck(FIRST_CHECK_DELAY_MS);
  }

  private scheduleCheck(ms: number): void {
    if (this.checkTimer) clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(() => void this.background(), ms);
  }

  private async background(): Promise<void> {
    if (backgroundChecks(launcher.settings.updates.mode) && !this.busy && !this.wantInstall) {
      await this.check(false);
    }
    this.scheduleCheck(CHECK_INTERVAL_MS);
  }

  /** Ask the update endpoint. Errors are shown only when `manual`. */
  async check(manual: boolean): Promise<void> {
    if (this.busy) return;
    this.phase = "checking";
    if (manual) {
      this.message = null;
      this.dismissed = false;
    }
    try {
      const found = await checkForUpdate(CHECK_TIMEOUT_MS);
      this.checkedAt = new Date();
      if (this.found && this.found !== found) await this.found.close().catch(() => {});
      this.found = found;
      this.downloaded = false;
      this.opened = false;
      if (!found) {
        this.reset("current");
        return;
      }
      const games = this.bundled;
      void record("update.available", {
        fromVersion: found.currentVersion,
        toVersion: found.version,
      });
      this.candidate = {
        version: found.version,
        notes: found.notes,
        date: found.date,
        servers: candidateServers(
          found.rawJson,
          games.map((game) => game.id),
        ),
      };
      this.offer = evaluateCandidate({
        currentVersion: launcher.info?.launcher_version ?? found.currentVersion,
        games,
        candidate: this.candidate,
        skippedVersion: launcher.settings.updates.skipped_version,
      });
      if (this.offer.kind === "refused") {
        this.phase = "refused";
        this.step = "nothing";
        this.message = this.offer.message;
        return;
      }
      if (this.offer.kind === "none") {
        this.reset("current");
        return;
      }
      this.phase = "available";
      this.message = null;
      await this.decide(manual);
    } catch (e) {
      // Offline, or the endpoint is unreachable: quiet unless asked.
      void record("update.failed", { stage: "check" });
      this.phase = manual ? "error" : "idle";
      if (manual) this.message = `Could not check for updates: ${text(e)}`;
    }
  }

  private reset(phase: Phase): void {
    this.phase = phase;
    this.candidate = null;
    this.offer = null;
    this.step = "nothing";
    this.wantInstall = false;
  }

  /** Every added game with a server is asked; the first that says no decides. */
  private async readGate(): Promise<Gate> {
    const gates: Gate[] = [];
    for (const game of this.games) {
      if (!game.updates || !game.added) continue;
      try {
        gates.push(await game.updates.gate());
      } catch (e) {
        gates.push({
          allowed: false,
          reason: "unverified-session",
          message: `The update waits: could not check ${game.name} for a running session (${text(e)}).`,
        });
      }
    }
    return firstRefusal(gates);
  }

  /** Copy the saves of each added game whose server the update changes. */
  private async backUp(changes: readonly ServerChange[]): Promise<void> {
    for (const change of changes) {
      const game = this.games.find((g) => g.id === change.game);
      if (!game?.updates || !game.added) continue;
      const report = await game.updates.backup(change.from, change.to);
      this.backups = [...this.backups, { name: game.name, report }];
    }
  }

  private async decide(manual: boolean): Promise<void> {
    if (!this.offer) return;
    const mode = effectiveMode(launcher.settings.updates.mode, this.canInstall);
    if (mode === "auto") this.gate = await this.readGate();
    this.step = nextStep({
      mode,
      offer: this.offer,
      gate: this.gate,
      dismissed: this.dismissed,
      manual,
      canInstall: this.canInstall,
    });
    if (this.step === "install") await this.install();
    else if (this.step === "wait") this.waitForSession();
  }

  private waitForSession(): void {
    this.wantInstall = true;
    this.phase = "waiting";
    this.message = this.gate && !this.gate.allowed ? this.gate.message : null;
    if (this.waitTimer) clearTimeout(this.waitTimer);
    this.waitTimer = setTimeout(() => void this.install(), WAIT_RETRY_MS);
  }

  /**
   * Update: download, then with Play held re-check that no session runs,
   * copy the saves if the server changes, and hand over to the installer.
   * A running session makes it wait and try again every minute.
   */
  async install(): Promise<void> {
    if (!this.canInstall) return;
    if (!this.found || this.offer?.kind !== "offer") return;
    if (this.phase === "downloading" || this.phase === "installing") return;
    this.wantInstall = true;
    this.step = "banner";
    const found = this.found;
    const changes = this.offer.changes;
    const operation = new DiagnosticOperation("update", undefined, {
      fromVersion: found.currentVersion,
      toVersion: found.version,
    });
    try {
      if (!this.downloaded) {
        this.phase = "downloading";
        this.progress = { downloaded: 0, total: null };
        await found.download((downloaded, total) => (this.progress = { downloaded, total }));
        await operation.event("update.verified", { toVersion: found.version });
        this.downloaded = true;
      }
      this.phase = "installing";
      this.gate = await this.readGate();
      if (!this.gate.allowed) {
        void operation.event("update.deferred", { reason: this.gate.reason }, "cancelled");
        this.waitForSession();
        return;
      }
      try {
        await this.backUp(changes);
      } catch (e) {
        this.phase = "error";
        void operation.event("update.failed", { stage: "backup" }, "failed");
        this.message = `Your saves could not be copied, so the update did not install: ${text(e)}`;
        return;
      }
      await operation.event("update.installing", { toVersion: found.version }, "handoff");
      await found.install();
      await operation.event("update.installed", { toVersion: found.version }, "finished");
    } catch (e) {
      this.phase = "error";
      void operation.event(
        "update.failed",
        { stage: this.downloaded ? "install" : "download", toVersion: found.version },
        "failed",
      );
      this.message = this.downloaded
        ? `The update did not install: ${text(e)}`
        : `The update could not be downloaded: ${text(e)}`;
    }
  }

  /**
   * No-install copy: open the new version's release page. When it bundles a
   * different server, copy the saves first, as an install would, and not
   * while a session runs. Replacing the files is then the user's.
   */
  async download(): Promise<void> {
    if (this.canInstall || this.offer?.kind !== "offer" || !this.candidate) return;
    const page = downloadPage(this.candidate.version);
    if (!page) return;
    const changes = this.offer.changes;
    if (changes.length > 0) {
      const gate = await this.readGate();
      if (!gate.allowed) {
        this.phase = "error";
        this.message = `Stop your session first: your saves are copied before you download a launcher with ${changes.map((c) => `${c.name} server ${c.to}`).join(" and ")}.`;
        return;
      }
      try {
        await this.backUp(changes);
      } catch (e) {
        this.phase = "error";
        this.message = `Your saves could not be copied, so the download page was not opened: ${text(e)}`;
        return;
      }
    }
    try {
      await openUrl(page);
      this.phase = "available";
      this.message = null;
      this.opened = true;
    } catch (e) {
      this.phase = "error";
      this.message = `The download page did not open: ${text(e)}. It is ${page}`;
    }
  }

  /** Later: hide the banner and cancel a pending install until the next check. */
  later(): void {
    this.dismissed = true;
    this.wantInstall = false;
    if (this.waitTimer) clearTimeout(this.waitTimer);
    this.step = "nothing";
    if (this.phase === "waiting" || this.phase === "error") this.phase = "available";
  }

  async skip(): Promise<void> {
    if (!this.candidate) return;
    await launcher.save({
      updates: { ...launcher.settings.updates, skipped_version: this.candidate.version },
    });
    this.later();
    if (this.offer?.kind === "offer") this.offer = { ...this.offer, skipped: true };
  }

  async setMode(mode: UpdateMode): Promise<void> {
    await launcher.save({ updates: { ...launcher.settings.updates, mode } });
    if (mode === "auto" && this.phase === "available") await this.decide(false);
  }
}

export const updater = new Updater();
