<script lang="ts">
  // A key, drawn small: light grey with dark letters, like a console's
  // shoulder-button marks beside the tabs and the button marks in the hints.
  let { label }: { label: string } = $props();
</script>

<kbd>{label}</kbd>

<style>
  kbd {
    display: inline-grid;
    place-items: center;
    min-width: 18px;
    height: 13px;
    padding: 0 4px;
    box-sizing: border-box;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.6);
    color: #1d1e21;
    font-family: var(--font-ui);
    font-size: 8px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0.02em;
  }
</style>
