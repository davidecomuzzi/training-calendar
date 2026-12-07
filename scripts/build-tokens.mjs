// Generates src/styles/tokens.css from design/tokens.json. Run: npm run tokens
import { readFileSync, writeFileSync } from 'node:fs'

const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8'))
const resolve = (v) => {
  const m = typeof v === 'string' && v.match(/^\{(.+)\}$/)
  if (!m) return v
  return resolve(m[1].split('.').reduce((n, k) => n[k], tokens))
}
const { primitive: p, semantic: s } = tokens
const block = (entries) => entries.map(([name, value]) => `  --${name}: ${resolve(value)};`).join('\n')
const mode = (m) => [
  ...Object.entries(s[m].color).map(([k, v]) => [`color-${k}`, v]),
  ...Object.entries(s[m].shadow).map(([k, v]) => [`shadow-${k}`, v]),
]
const role = (r) =>
  `${s.typography.weight[r.weight]} ${s.typography.size[r.size]}/${s.typography['line-height'][r['line-height']]} ${p.font.sans}`
// Touch screens: bigger controls and 16px field text (semantic.coarse overrides).
const coarse = [
  ...Object.entries(s.coarse.size).map(([k, v]) => [`size-${k}`, v]),
  ...Object.entries(s.coarse.role).map(([k, r]) => [`font-${k}`, role(r)]),
]
const shared = [
  ...Object.entries(p.font).map(([k, v]) => [`font-${k}`, v]),
  ...Object.entries(s.typography.size).map(([k, v]) => [`text-${k}`, v]),
  ...Object.entries(s.typography.weight).map(([k, v]) => [`weight-${k}`, v]),
  ...Object.entries(s.typography['line-height']).map(([k, v]) => [`leading-${k}`, v]),
  ...Object.entries(s.typography.tracking).map(([k, v]) => [`tracking-${k}`, v]),
  // Text roles as font shorthands: "600 1.5rem/1.15 <sans stack>".
  ...Object.entries(s.typography.role).map(([k, r]) => [`font-${k}`, role(r)]),
  ...Object.entries(p.space).map(([k, v]) => [`space-${k}`, v]),
  ...Object.entries(p.radius).map(([k, v]) => [`radius-${k}`, v]),
  ...Object.entries(s.size).map(([k, v]) => [`size-${k}`, v]),
  // Layout rhythm: --gap-related, --gap-item, --gap-group, --gap-section, --inset-card, --inset-panel.
  ...Object.entries(s.space).filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, v]),
  ...Object.entries(p.duration).map(([k, v]) => [`dur-${k}`, v]),
  ...Object.entries(p.easing).map(([k, v]) => [`ease-${k}`, v]),
]

const css = `/* Generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit by hand. */
/* Breakpoints (media queries cannot read custom properties): md ${p.breakpoint.md}, sm ${p.breakpoint.sm} */
:root {
  color-scheme: light dark;
${block(shared)}
${block(mode('light'))}
}

@media (prefers-color-scheme: dark) {
  :root {
${block(mode('dark')).replace(/^/gm, '  ')}
  }
}

@media (pointer: coarse) {
  :root {
${block(coarse).replace(/^/gm, '  ')}
  }
}
`
writeFileSync('src/styles/tokens.css', css)
console.log(`tokens.css: ${shared.length + mode('light').length} custom properties`)
