import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  // Relative asset paths so the site works under any path, e.g. GitHub Pages' /training-calendar/.
  base: './',
})
