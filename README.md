# Card Table

Offline card games for iPad (works as a Home Screen web app): **Russian 1000**, **Rummy 500** (2 or 3 players), **Cribbage** (2 or 3 players). Gin Rummy code is kept in js/gin.js but no longer on the home screen.

- Fair: crypto-random shuffles; bots only use information a human player would have.
- Bots think by simulating possible hands (Monte Carlo), each with its own personality.
- Progress saves automatically.

Bot self-play tests: `node test/thousand_selfplay.js 5`, `node test/rummy_selfplay.js 10 3`, `node test/crib_selfplay.js 20 3`.
