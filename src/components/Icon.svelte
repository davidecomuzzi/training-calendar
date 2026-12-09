<script lang="ts">
  type Name = 'chevron-left' | 'chevron-right' | 'chevron-down' | 'plus' | 'arrow-left' | 'close' | 'trash' | 'more' | 'settings' | 'timer' | 'minus'

  let { name }: { name: Name } = $props()

  const PATHS: Record<Name, string> = {
    'chevron-left': 'M15 6l-6 6 6 6',
    'chevron-right': 'M9 6l6 6-6 6',
    'chevron-down': 'M6 9l6 6 6-6',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
    close: 'M6 6l12 12M18 6L6 18',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    // A stopwatch: dial, hand, crown.
    timer: 'M19 13a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 13V9.5M10 3h4M12 3v3',
    // A gear: eight teeth around a ring, a round hole in the middle.
    settings: 'M10.14 5.05L10.51 2.62L13.49 2.62L13.86 5.05A7.2 7.2 0 0 1 15.60 5.76L17.58 4.31L19.69 6.42L18.24 8.40A7.2 7.2 0 0 1 18.95 10.14L21.38 10.51L21.38 13.49L18.95 13.86A7.2 7.2 0 0 1 18.24 15.60L19.69 17.58L17.58 19.69L15.60 18.24A7.2 7.2 0 0 1 13.86 18.95L13.49 21.38L10.51 21.38L10.14 18.95A7.2 7.2 0 0 1 8.40 18.24L6.42 19.69L4.31 17.58L5.76 15.60A7.2 7.2 0 0 1 5.05 13.86L2.62 13.49L2.62 10.51L5.05 10.14A7.2 7.2 0 0 1 5.76 8.40L4.31 6.42L6.42 4.31L8.40 5.76A7.2 7.2 0 0 1 10.14 5.05ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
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
