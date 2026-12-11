<script lang="ts">
  // A check mark that draws itself in when it appears.
  let { size = 20 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  <path class="ps-tick" pathLength="1" d="M5 12.5 L9.5 17 L19 7.5" />
</svg>
