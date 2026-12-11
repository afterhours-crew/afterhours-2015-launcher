<script lang="ts">
  import PresenceRow from "$lib/components/PresenceRow.svelte";
  import { ID } from "./nav";

  // This game's rows on the launcher's Settings → General.
</script>

<div class="ps-section">Discord</div>
<PresenceRow
  game={ID}
  description="Shows that you are starting the game, driving or hosting, and for how long. Discord must be open with activity sharing on. Your driver name, save, mods and server address are never shared."
/>
