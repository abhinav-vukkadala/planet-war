# Planet War

A browser-based space strategy game for two players, with a solo mode. Split your fleet between Alpha and Beta, then host a public room, share a private room code, or join an open room. Battles begin once both fleets are locked in. The server determines the result, and each browser animates the same battle. Win more battlefields to take the match. Surviving ships break ties.

## Project layout

- `pages/` contains the main menu, sign-in, lobby, battle view, and battle log.
- `static/` contains browser JavaScript, CSS, planet textures, ship geometry, sounds code, and game art. The battle simulation rules are in `static/js/`.
- `worker/` contains the REST API, match coordination, account registration, and sessions.
- `drizzle/` contains the SQL migrations for matches, accounts, and sessions.
- `build.mjs` builds the site and bundles the shared battle rules into the server.
- `scripts/generate-lava-planet.py` regenerates the homepage texture. The generated texture is included. Regeneration uses NumPy and Pillow.

## Build

Use Node.js 22 or newer. From this directory, run:

```sh
node build.mjs
```

The build emits a JavaScript Worker at `dist/server/index.js` with the frontend bundled inside it. The backend expects a Cloudflare D1 binding named `DB`. Apply the migrations in `drizzle/` in filename order to initialize an empty database.

The build also emits a Wrangler configuration with a placeholder database ID. For local testing with Wrangler, run these commands from the project root after building:

```sh
npx wrangler d1 migrations apply DB --local --config dist/server/wrangler.json
npx wrangler dev --local --config dist/server/wrangler.json
```

Open the localhost URL printed by Wrangler. Create a Planet War account from **Play**. To test multiplayer, use two separate browser profiles and two accounts, then create a private room in one profile and join with its code in the other.

The live site uses ChatGPT Sites for hosting and its optional ChatGPT sign-in. For deployment outside Sites, configure your own hosting and database, and use an authentication configuration appropriate to that host. GitHub can store the source repository.

## Asset credits

- Homepage Lava World adapted from [Deep-Fold's Pixel Planet Generator](https://deep-fold.itch.io/pixel-planet-generator). See [the retained MIT license](static/art/deep-fold-license.txt).
- Fleet archive ship geometry from [Shipyard](https://exoticspices.github.io/shipyard/).
- Three.js license is included in [static/three-license.txt](static/three-license.txt).
