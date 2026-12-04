# Teyvat Bingo

A bingo card generator for Genshin Impact challenges you can finish with free, in-game play only (no wishes, top-ups or paid passes). Built with React, TypeScript, Vite and MUI (Material UI).

## Features

- Deal a random 3×3, 4×4 or 5×5 card from 75 built-in challenges (Explore, Gather, Combat, Reactions, Daily), with an optional free center square.
- Tap squares to mark them; completed rows, columns and diagonals light up gold.
- Add, edit and delete your own challenges and mix them into new cards.
- Every card has a code. The same code, size and options deal the same card, so friends can race on one card.
- Your challenges, settings and current card are saved in the browser (localStorage). No accounts.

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
- `src/theme.ts` – MUI theme (blue palette, light and dark)

Fan-made and unofficial. Not affiliated with HoYoverse.
