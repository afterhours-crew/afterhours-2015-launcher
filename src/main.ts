import { installDiagnostics } from "$lib/state/diagnostics";
import { mount } from "svelte";
import "./app.css";
import App from "./App.svelte";
import { GAMES } from "$lib/games/registry";
import { components } from "$lib/state/components.svelte";
import { router } from "$lib/state/router.svelte";
import { updater } from "$lib/state/updater.svelte";

// The games this launcher is built with (games/games.json): their pages get
// addresses, and the updater asks them about the servers it bundles.
router.use(GAMES);
installDiagnostics(() =>
  [router.route.view, router.route.game, router.route.section].filter(Boolean).join("/"),
);
updater.use(GAMES);
components.use(GAMES);

mount(App, { target: document.getElementById("app")! });
