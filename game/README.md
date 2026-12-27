# grabland

A world conquest board game for 2 to 8 friends on their phones: 42 territories, plastic armies, red and white dice, territory cards. About six minutes, because everyone plays at once.

The board, pieces and cards are drawn for this game. No artwork from any published game is used.

    npm install
    npm start        # http://localhost:8080
    npm test

To try it alone, make a room and add bots, or fill it with scripted friends: `node test/friends.mjs ROOM 7`.

## Rules

- Every round you get troops: a third of your lands (at least 3), plus the bonus of each continent you hold.
- Take at least one land and you draw a territory card next round. Three alike, or one of each, trade for troops: 4, 6, 8, 10, 12, 15, then 5 more each time, whoever trades. Trading a card of a land you hold puts 2 extra troops on it. At 5 cards you trade automatically.
- Tap your land to add troops, hold to pour, drag to a neighbour to attack or move.
- Fights use real dice: attacker up to 3, defender up to 2, ties to the defender. The percentage shown is the true chance.
- Knock someone out to take their cards. They become a ghost and give 2 troops to any land each round.
- Win by reaching the land goal, or by holding the most after the last round.

Numbers to tune are at the top of `shared/engine.js`.

## Layout

- `shared/` rules, the world map, odds and bots. Runs on the server, and in the browser for the home-page demo.
- `server/server.js` rooms and connections. It decides every roll. Rooms are kept in memory, so run one instance; a restart ends the games in progress.
- `client.js` drawing, touch, sound. The board is wide, so on an upright phone the whole game is drawn sideways.
- `tools/` how the map (`shared/world.js`, from public domain Natural Earth outlines) and the pieces (`pieces.webp`) were made. Not needed to run the game.

## Hosting

Any host that runs Node and allows WebSockets. On Railway, set the root directory to `game`; it uses `npm start` and `PORT`.
The server also serves the page. To serve the page from somewhere else, put the server's `wss://` address in the `game-server` meta tag in `index.html`.
