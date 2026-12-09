<script lang="ts">
  import IconArrowBigUp from "@tabler/icons-svelte/icons/arrow-big-up";
  import IconArrowBigUpFilled from "@tabler/icons-svelte/icons/arrow-big-up-filled";
  import IconBackspace from "@tabler/icons-svelte/icons/backspace";
  import { navScope } from "./focus";
  import { portal } from "./portal";
  import { keys, press, type Layout, type Typing } from "./keyboard";
  import { play } from "./sound";
  import "./console.css";

  // The on-screen keyboard, as the console's: a dark panel with the text on
  // top, a "Hide Password" switch for passwords, eleven keys a row, and a
  // bottom row of Shift, ABC / @#:, space, delete and Done. Arrows move over
  // the keys, Cross types; a real keyboard types straight in. Done keeps the
  // text; Circle closes without it. Without a controller (`keys` off) the
  // panel pops out the same way with only its text field: type, then Enter
  // or Done keeps it, Escape closes without it.
  let {
    title,
    value,
    password = false,
    maxLength = Infinity,
    keys: onScreen = true,
    onDone,
    onCancel,
  }: {
    title: string;
    value: string;
    password?: boolean;
    maxLength?: number;
    /** The on-screen keys; off with a keyboard and mouse. */
    keys?: boolean;
    onDone: (text: string) => void;
    onCancel: () => void;
  } = $props();

  let typed: Typing = $state({ text: "", shift: false });
  let layout: Layout = $state("abc");
  let hide = $state(true);
  $effect.pre(() => {
    typed = { text: value, shift: false };
  });

  let rows = $derived(keys(layout, typed.shift));
  let shown = $derived(password && hide ? "•".repeat(typed.text.length) : typed.text);

  function type(key: string) {
    typed = press(typed, key, maxLength);
    play("key");
  }

  // A real keyboard types into it. Escape still closes (the focus engine).
  function keydown(event: KeyboardEvent) {
    // Without the keys, the text field takes the typing itself.
    if (!onScreen) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Backspace") {
      event.preventDefault();
      type("delete");
    } else if (event.key.length === 1 && event.key !== " ") {
      event.preventDefault();
      typed = press({ ...typed, shift: false }, event.key, maxLength);
      play("key");
    } else if (event.key === " " && !(event.target as HTMLElement)?.closest("[data-nav]")) {
      event.preventDefault();
      type("space");
    }
  }
</script>

<div class="ps-layer" use:portal>
  <div class="ps-scrim" role="presentation"></div>
  <div
    class="ps-panel board"
    data-text-panel
    role="dialog"
    aria-label={title}
    tabindex="-1"
    use:navScope={{ onBack: onCancel }}
    onkeydown={keydown}
  >
    {#if !onScreen}
      <input
        class="field plain"
        data-nav
        data-nav-default
        type={password && hide ? "password" : "text"}
        bind:value={typed.text}
        placeholder={title}
        maxlength={Number.isFinite(maxLength) ? maxLength : undefined}
        spellcheck="false"
        autocomplete="off"
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onDone(typed.text);
          }
        }}
      />
    {:else}
      <div class="field">
        {#if shown}
          <span class="text"
            >{shown.slice(0, -1)}{#key typed.text}<span class="last">{shown.slice(-1)}</span
              >{/key}</span
          >
        {:else}
          <span class="text placeholder">{title}</span>
        {/if}
        <span class="caret" aria-hidden="true"></span>
      </div>
    {/if}
    {#if password}
      <button
        type="button"
        class="hide"
        data-nav
        role="switch"
        aria-checked={hide}
        onclick={() => (hide = !hide)}
      >
        Hide Password
        <span class="switch" class:on={hide} aria-hidden="true"><span></span></span>
      </button>
    {/if}
    {#if !onScreen}
      <div class="plain-foot">
        <span>Enter keeps it · Esc closes without it</span>
        <button type="button" class="key done" data-nav onclick={() => onDone(typed.text)}
          >Done</button
        >
      </div>
    {:else}
      <div class="keys">
        {#each rows as row, r (r)}
          <div class="row">
            {#each row as key, k (k)}
              <button
                type="button"
                class="key"
                data-nav-quiet
                data-nav
                data-nav-default={r === 1 && k === 0 ? "" : undefined}
                onclick={() => type(key)}>{key}</button
              >
            {/each}
          </div>
        {/each}
        <div class="row bottom">
          <button
            type="button"
            class="key wide"
            data-nav-quiet
            data-nav
            aria-label="Shift"
            aria-pressed={typed.shift}
            onclick={() => type("shift")}
          >
            {#if typed.shift}<IconArrowBigUpFilled size={18} />{:else}<IconArrowBigUp
                size={18}
                stroke={1.8}
              />{/if}
          </button>
          <button
            type="button"
            class="key wide"
            data-nav-quiet
            class:current={layout === "abc"}
            data-nav
            onclick={() => (layout = "abc")}>ABC</button
          >
          <button
            type="button"
            class="key wide"
            data-nav-quiet
            class:current={layout === "symbols"}
            data-nav
            onclick={() => (layout = "symbols")}>@#:</button
          >
          <button
            type="button"
            class="key space"
            data-nav-quiet
            data-nav
            aria-label="Space"
            onclick={() => type("space")}
          ></button>
          <button
            type="button"
            class="key wide"
            data-nav-quiet
            data-nav
            aria-label="Delete"
            onclick={() => type("delete")}><IconBackspace size={18} stroke={1.8} /></button
          >
          <button type="button" class="key done" data-nav onclick={() => onDone(typed.text)}
            >Done</button
          >
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  /* Without the keys: the text field itself, and Done under it. */
  input.plain {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.5);
    outline: none;
    color: var(--ps-text);
    font: inherit;
  }
  input.plain::placeholder {
    color: var(--ps-dim);
  }
  .plain-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-top: 14px;
  }
  .plain-foot span {
    font-size: 13px;
    color: var(--ps-soft);
  }
  .plain-foot .done {
    min-width: 140px;
  }
  .board {
    position: fixed;
    z-index: 51;
    left: 50%;
    top: 50%;
    width: 640px;
    transform: translate(-50%, -50%);
    padding: 14px 14px 12px;
    box-sizing: border-box;
    animation: board-in 220ms var(--ps-ease);
    outline: none;
  }
  .field {
    display: flex;
    align-items: center;
    height: 44px;
    padding: 0 12px;
    border-radius: var(--ps-radius);
    background: rgba(255, 255, 255, 0.06);
    font-size: 18px;
  }
  @keyframes board-in {
    from {
      opacity: 0;
      transform: translate(-50%, calc(-50% + 14px));
    }
  }
  .last {
    display: inline-block;
    animation: type-in 140ms var(--ps-spring);
  }
  @keyframes type-in {
    from {
      transform: translateY(6px) scale(0.7);
      opacity: 0;
    }
  }
  .placeholder {
    color: var(--ps-dim);
  }
  .caret {
    width: 1.5px;
    height: 22px;
    margin-left: 2px;
    background: #fff;
    animation: blink 1s steps(1) infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0;
    }
  }
  .hide {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 8px auto 2px;
    height: 32px;
    padding: 0 10px;
    border-radius: var(--ps-radius);
    border: 1px solid transparent;
    font-size: 13px;
    color: var(--ps-text);
  }
  .hide:focus {
    border-color: var(--ps-focus-line);
    background: var(--ps-focus-fill);
  }
  .switch {
    position: relative;
    width: 30px;
    height: 16px;
    border-radius: 8px;
    box-sizing: border-box;
    border: 1.5px solid rgba(255, 255, 255, 0.55);
  }
  .switch span {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.7);
    transition: transform 140ms var(--ps-ease);
  }
  .switch.on {
    background: var(--ps-blue);
    border-color: var(--ps-blue);
  }
  .switch.on span {
    background: #fff;
    transform: translateX(14px);
  }
  .keys {
    margin-top: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(11, minmax(0, 1fr));
    gap: 2px;
  }
  .row.bottom {
    grid-template-columns: 1fr 1.4fr 1.4fr 3fr 1fr 2.2fr;
    margin-top: 6px;
    padding-top: 6px;
    border-top: 1px solid var(--ps-line);
  }
  .key {
    height: 40px;
    border-radius: var(--ps-radius);
    display: grid;
    place-items: center;
    color: var(--ps-text);
    font-size: 17px;
    border: 1px solid transparent;
  }
  .key {
    transition: none;
  }
  .key:focus {
    background: #fff;
    color: #111;
    transition:
      background 90ms var(--ps-ease) 20ms,
      color 90ms var(--ps-ease) 20ms;
  }
  .key.current {
    color: #fff;
    font-weight: 700;
    box-shadow: inset 0 -2px 0 rgba(255, 255, 255, 0.7);
  }
  .key.current:focus {
    color: #111;
  }
  .key.space::after {
    content: "";
    width: 40%;
    height: 8px;
    border: 1.5px solid currentColor;
    border-top: 0;
  }
  .key.done {
    background: rgba(255, 255, 255, 0.12);
    font-size: 15px;
    font-weight: 600;
  }
  .key.done:focus {
    background: #fff;
  }
  .wide {
    font-size: 13px;
    font-weight: 600;
  }
</style>
