# palao server

Live rooms for [palao](https://raiyaanlikesbread.tech/palao/), a hide and chase game across Kolkata. The page is in `/palao`; this folder is the server and is not published with the site.

- `map.js` the board (edit station names, positions and routes here)
- `rules.js` the game, with no networking
- `bots.js` computer players
- `room.js` one private room, and what each player is allowed to see
- `server.js` websockets and room codes

```
npm install
npm run dev      # play at http://localhost:8787/palao/
npm test
npm run balance  # computer vs computer win rates
```

Rooms live in memory, so restarting the server ends any games in progress. Run a single instance.
