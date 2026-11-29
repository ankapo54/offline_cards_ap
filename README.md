# Card Table

Offline card games for iPad (works as a Home Screen web app): **Russian 1000**, **Gin Rummy**, **Cribbage** (2 or 3 players).

- Fair: crypto-random shuffles; bots only use information a human player would have.
- Bots think by simulating possible hands (Monte Carlo), each with its own personality.
- Progress saves automatically.

Bot self-play tests: `node test/thousand_selfplay.js 5`, `node test/gin_selfplay.js 10`, `node test/crib_selfplay.js 20 3`.
