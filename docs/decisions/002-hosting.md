# 002: Hosting

Status: accepted (2026-11-24)

## Context
The owner wants to use the calendar as a website, not only on a local dev server. The app is a static `dist/` with no backend; data stays in each browser's `localStorage`.

## Options
1. **GitHub Pages** (chosen): free, deploys from a GitHub Actions workflow on every push to `main`. The owner already uses GitHub. On the free plan the repository must be public (code only; no personal data is in the repo).
2. Netlify: free, private repo possible, CLI deploys; one more account to manage.
3. Vercel: same trade-offs as Netlify.

## Decision
GitHub Pages from the public repository `davidecomuzzi/training-calendar`, built by `.github/workflows/deploy.yml` (check, test, build, publish `dist/`). Vite uses `base: './'` so assets load under the `/training-calendar/` path. Commits use the GitHub noreply email.

## Consequences
- The site is public at `https://davidecomuzzi.github.io/training-calendar/`. Anyone with the link sees an empty calendar; logs never leave the visitor's own browser.
- Each device and browser keeps its own log. There is no sync between phone and laptop (the owner accepted this for now; see open questions).
- A failing check or test stops the deploy, so the live site only changes when `main` is green.
