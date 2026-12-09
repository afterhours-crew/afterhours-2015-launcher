<script lang="ts">
  import IconClipboard from "@tabler/icons-svelte/icons/clipboard";
  import Notice from "$lib/console/Notice.svelte";
  import Row from "$lib/console/Row.svelte";
  import TextField from "$lib/console/TextField.svelte";

  // A pairing code: too long to type comfortably, so besides the kit's text
  // field (on-screen keyboard) it takes a paste. Ctrl+V while the field or
  // its keyboard is highlighted pastes into it, and the Paste row reads the
  // clipboard for a pad or a mouse.
  let {
    label,
    value = $bindable(""),
    placeholder = "192.168.1.32:61234/…",
  }: { label: string; value?: string; placeholder?: string } = $props();

  let problem = $state<string | null>(null);

  function pasted(event: ClipboardEvent) {
    const text = event.clipboardData?.getData("text")?.trim();
    if (!text) return;
    event.preventDefault();
    problem = null;
    value = text;
  }

  async function paste() {
    problem = null;
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) value = text;
      else problem = "The clipboard is empty. Copy the code on the other PC first.";
    } catch {
      problem = "Could not reach the clipboard. Type the code instead.";
    }
  }
</script>

<div class="code" onpaste={pasted}>
  <TextField {label} bind:value {placeholder} />
  <Row
    label="Paste {label}"
    description="Puts the code copied on the other PC into {label}. Ctrl+V on the field does the same."
    onclick={paste}
  >
    {#snippet icon()}<IconClipboard size={20} stroke={1.7} />{/snippet}
  </Row>
  {#if problem}<Notice kind="warn">{problem}</Notice>{/if}
</div>

<style>
  .code {
    display: contents;
  }
</style>
