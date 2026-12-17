# timer.sh

A retro terminal-style countdown timer built with Vue 3 + Vite, ready for Cloudflare Pages.

## Data & persistence

Everything (duration, cooldown, running/finished state, end time, +10s cooldown) is saved to the
browser's `localStorage` under the key `timer.sh.v1`. There is no backend, so:

- a refresh or closed tab resumes exactly where it left off (a running timer keeps counting down);
- every device / browser keeps its own timer, fully independent of any other.

To wipe a device's state: open DevTools → Application → Local Storage → delete `timer.sh.v1`.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs to dist/
```

## Deploy to Cloudflare

`wrangler.toml` serves `dist/` as static assets, so the same config works for Cloudflare's Git builds and the CLI.

**Option A — Git integration (dashboard)**

1. Push this folder to a GitHub/GitLab repo.
2. Cloudflare dashboard → Workers & Pages → Create → Import a repository.
3. Build settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy` (the default)

**Option B — Wrangler CLI**

```bash
npx wrangler login
npm run deploy     # builds, then runs: wrangler deploy
```

The project name comes from `wrangler.toml` (`timer-sh`); change it there if you like.

## Controls

- **start** / Space — start the countdown
- **reset** — resets immediately when idle; while running it asks for the reset code (`1337`, set in `src/App.vue`)
- **+10s** — adds 10 seconds, then locks for the cooldown period

Note: the reset code lives in client-side code, so it's a speed bump, not security.
