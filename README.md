# Teyvat Bingo

A bingo card generator for Genshin Impact challenges you can finish with free, in-game play only (no wishes, top-ups or paid passes). Built with React, TypeScript, Vite and MUI (Material UI).

## Features

- Deal a random 3×3, 4×4 or 5×5 card from 75 built-in challenges (Explore, Gather, Combat, Reactions, Daily), with an optional free center square.
- Tap squares to mark them; completed rows, columns and diagonals light up gold.
- Add, edit and delete your own challenges and mix them into new cards.
- Every card has a code. Cards are saved online under their code on the hosted page, so a friend who loads the code gets the exact same squares, custom challenges included. Elsewhere the code re-deals from your own list.
- Your challenges, settings and current card are saved in the browser (localStorage). No accounts.
- Multiplayer: start a game to get a game code, and a friend joins with it. You share one card, each player's marks sync live (friends' marks show as coloured dots), and the scoreboard shows who got bingo first. "New card for everyone" starts a fresh round.

## Run it

```bash
npm install
npm run dev          # local dev server
npm run build        # production build in dist/
npm run build:single # one self-contained dist-single/index.html
```

## Where things live

- `src/data/challenges.ts` – the built-in challenge list
- `src/lib/card.ts` – dealing a card and finding bingo lines
- `src/lib/rng.ts` – seeded shuffle behind card codes
- `src/lib/storage.ts` – guarded localStorage helpers
- `src/components/` – the board and the challenge manager
- `src/lib/cloud.ts`, `src/lib/useGame.ts` – multiplayer sync. Today it uses the realtime store of the hosted Claude artifact page (`window.claude`); in local dev multiplayer shows as unavailable. To self-host, implement the small `CloudDB`/`CloudUser` interfaces in `cloud.ts` over Firebase, Supabase or similar.
- `src/components/GamePanel.tsx` – start/join a game, scoreboard
- `src/theme.ts` – MUI theme (blue palette, light and dark)

Fan-made and unofficial. Not affiliated with HoYoverse.
