# Quality baseline

- WCAG 2.2 AA: text 4.5:1, UI parts 3:1 (`npm run contrast`), full keyboard use, visible focus, `prefers-reduced-motion` respected.
- Privacy: no third-party requests, no analytics, no cookies, system fonts only. Data never leaves the browser.
- Performance: JS under 100 kB gzip; the year renders without visible delay.

## Checklist before each feature is done
- [ ] `npm run check`, `npm test`, `npm run build` pass
- [ ] Works with keyboard only
- [ ] Checked in light and dark mode
- [ ] Year view fits a 1440×900 viewport without scrolling
