# Teyvat Bingo

A bingo card generator for Genshin Impact challenges you can finish with free, in-game play only (no wishes, top-ups or paid passes). Built with React, TypeScript, Vite and MUI (Material UI).

## Features

- Deal a random 3×3, 4×4 or 5×5 card from 129 built-in challenges (Explore, Gather, Combat, Daily), with an optional free center square.
- Tap squares to mark them; completed rows, columns and diagonals light up gold.
- Add, edit and delete your own challenges and mix them into new cards.
- Every card has a code. Cards are saved online under their code on the hosted page, so a friend who loads the code gets the exact same squares, custom challenges included. Elsewhere the code re-deals from your own list.
- Your challenges, settings and current card are saved in the browser (localStorage). No accounts.
- Live bingo: enter a username (no account), start a game, and send friends the link or game code. Up to 8 players share one card, every player's board shows live as a mini board in the side panel (plus coloured dots on your card), players who close the page show as "away", and the scoreboard shows who got bingo first. "New card for everyone" starts a fresh round.
- Colours and teams (live games): each player picks their own colour (no two players share one) and can play solo or join Team 1 to 4, from the game panel once they're in a game (the choice is remembered for the next game). Teammates share one board: every square a teammate finishes counts for the whole team for bingo, full card and lockout, and shows in that teammate's colour. Only the teammate who finished a square can unmark it.
- Lockout (live games): turn on the Lockout switch before starting a game or dealing a new card for everyone. The first player to finish a square claims it in their colour and it locks for everyone else; the free space counts for everyone. With "To win: Most squares", the player with the most squares wins as soon as nobody can catch up.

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
- `src/lib/live.ts`, `src/lib/useGame.ts` – live game rooms. On the hosted Claude artifact page they use its realtime store (`src/lib/live-claude.ts`, `src/lib/cloud.ts`). Everywhere else (GitHub Pages, Netlify, local dev) they use a free public MQTT broker over secure WebSockets (`src/lib/live-mqtt.ts`), so there's no server to run and no sign-up. Set `VITE_LIVE_BROKER=wss://your-broker/mqtt` at build time to use your own broker. Game codes are the only thing keeping a room private, so don't put anything sensitive in a username.
- `src/lib/lockout.ts` – lockout rules: which side owns each square (earliest claim wins) and who has won
- `src/lib/teams.ts` – player colours, teams, and joining teammates' marks into one team board
- `src/components/GamePanel.tsx` – username, start/join a game, live player boards
- `src/theme.ts` – MUI theme (blue palette, light and dark)

Fan-made and unofficial. Not affiliated with HoYoverse.
