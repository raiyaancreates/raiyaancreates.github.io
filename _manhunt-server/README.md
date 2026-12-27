# manhunt server

Live rooms for [manhunt](https://raiyaanlikesbread.tech/manhunt/), a chase across London for you and your friends. The page is in `/manhunt`; this folder is the server and is not published with the site.

- `board.json` the board: 199 stations and every route
- `tools/` lays the board out and paints it (`python3 layout.py && python3 paint.py <folder with the Libre Baskerville woff2 files>`)
- `map.js` loads the board
- `rules.js` the game, with no networking
- `bots.js` computer players
- `room.js` one private room, and what each player is allowed to see
- `server.js` websockets and room codes

```
npm install
npm run dev      # play at http://localhost:8787/manhunt/
npm test
npm run balance  # computer vs computer win rates
```

Rooms live in memory, so restarting the server ends any games in progress. Run a single instance.
