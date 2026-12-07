<script lang="ts">
  type Name = 'chevron-left' | 'chevron-right' | 'chevron-down' | 'plus' | 'arrow-left' | 'close' | 'trash' | 'more'

  let { name }: { name: Name } = $props()

  const PATHS: Record<Name, string> = {
    'chevron-left': 'M15 6l-6 6 6 6',
    'chevron-right': 'M9 6l6 6-6 6',
    'chevron-down': 'M6 9l6 6 6-6',
    plus: 'M12 5v14M5 12h14',
    'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
    close: 'M6 6l12 12M18 6L6 18',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
  }
</script>

<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d={PATHS[name]} />
</svg>

<style>
  .icon {
    width: 1.15em;
    height: 1.15em;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
