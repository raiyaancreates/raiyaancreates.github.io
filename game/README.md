# grabland

A phone game for 2 to 8 friends. Take land, roll a bonus die, hold a region for extra troops. About six minutes.

    npm install
    npm start        # http://localhost:8080
    npm test

To try it alone, make a room and add bots, or fill it with scripted friends: `node test/friends.mjs ROOM 7`.

## Rules

- Every round you get troops: a third of your lands (at least 3), plus the bonus of each region you hold.
- Take at least one land and you also roll a die for 1 to 6 more next round.
- Tap your land to add troops, hold to pour, drag to a neighbour to attack or move.
- Fights use real dice: attacker up to 3, defender up to 2, ties to the defender. The percentage shown is the true chance.
- Knock someone out for 5 troops. They become a ghost and give 2 troops to any land each round.
- Win by reaching the land goal, or by holding the most after the last round.

Numbers to tune are at the top of `shared/engine.js`.

## Layout

- `shared/` rules, map maker, odds and bots. Runs on the server, and in the browser for the home-page demo.
- `server/server.js` rooms and connections. It decides every roll. Rooms are kept in memory, so run one instance; a restart ends the games in progress.
- `client.js` drawing, touch, sound.

## Hosting

Any host that runs Node and allows WebSockets. On Railway, set the root directory to `game`; it uses `npm start` and `PORT`.
The server also serves the page. To serve the page from somewhere else, put the server's `wss://` address in the `game-server` meta tag in `index.html`.
