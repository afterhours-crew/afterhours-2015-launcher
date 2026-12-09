<script lang="ts">
  import Keyboard from "./Keyboard.svelte";
  import { input } from "./input.svelte";
  import "./console.css";

  // A text setting. With a controller, as the console's "Password" row:
  // the row shows the text (dots for a password) and Cross opens the
  // on-screen keyboard to edit it. With a keyboard and mouse there is no
  // on-screen keyboard: the row holds a plain text field to type in.
  let {
    label,
    value = $bindable(""),
    placeholder = "Not set",
    password = false,
    maxLength = Infinity,
  }: {
    label: string;
    value?: string;
    placeholder?: string;
    password?: boolean;
    maxLength?: number;
  } = $props();

  let open = $state(false);
  let shown = $derived(
    value ? (password ? "•".repeat(Math.min(value.length, 12)) : value) : placeholder,
  );
</script>

{#if input.mode === "keys"}
  <label class="ps-row field">
    <span class="ps-label">{label}</span>
    <input
      data-nav
      type={password ? "password" : "text"}
      bind:value
      {placeholder}
      maxlength={Number.isFinite(maxLength) ? maxLength : undefined}
      spellcheck="false"
      autocomplete="off"
    />
  </label>
{:else}
  <button
    type="button"
    class="ps-row ps-hl"
    data-nav
    aria-haspopup="dialog"
    onclick={() => (open = true)}
  >
    <span class="ps-label">{label}</span>
    <span class="ps-value" class:empty={!value}>{shown}</span>
  </button>
{/if}

{#if open}
  <Keyboard
    title={label}
    {value}
    {password}
    {maxLength}
    onDone={(text) => {
      value = text;
      open = false;
    }}
    onCancel={() => (open = false)}
  />
{/if}

<style>
  /* The row is highlighted while its field has the caret. */
  .field {
    position: relative;
    border: 1px solid transparent;
    cursor: text;
  }
  .field:focus-within {
    border-color: var(--ps-focus-line);
    background-color: var(--ps-focus-fill);
    transition:
      border-color var(--ps-arrive) var(--ps-ease) var(--ps-arrive-delay),
      background-color var(--ps-arrive) var(--ps-ease) var(--ps-arrive-delay);
  }
  .field:focus-within::after {
    opacity: 0;
  }
  input {
    flex: 0 1 55%;
    min-width: 0;
    height: calc(var(--ps-row-height) - 18px);
    padding: 0 12px;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: var(--ps-radius);
    background: rgba(0, 0, 0, 0.25);
    color: var(--ps-text);
    font: inherit;
    font-size: var(--ps-value-font);
    outline: none;
  }
  input:focus {
    border-color: rgba(255, 255, 255, 0.5);
  }
  input::placeholder {
    color: var(--ps-dim);
  }
  .ps-value {
    max-width: 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .empty {
    color: var(--ps-dim);
  }
</style>
