# Planet War

Planet War is a browser strategy game. Split your fleet between two battlefields, then join a public room, invite a friend with a private code, or play solo. The server resolves the battle and records the result.

## Run locally

Install Node.js 24 or newer. From the project folder, run:

```sh
npm start
```

Open http://localhost:3000 and choose **Play** to create a Planet War account. For a two-player test, open it in two separate browser profiles, create an account in each, and share the private room code.

The server initializes the SQLite database at `data/planet-war.sqlite` and applies the SQL migrations on startup. Node provides SQLite support, and the project has no npm dependencies.

## Host on your server

Run the Node app behind HTTPS. Keep the database on a persistent disk. Set these environment variables for your host:

| Variable | Purpose | Example |
| --- | --- | --- |
| `PORT` | Port where Node listens | `3000` |
| `PUBLIC_URL` | Your public HTTPS origin, used to validate browser requests | `https://planetwar.example.com` |
| `DATABASE_PATH` | Path on a persistent disk where the Node process can write | `/srv/planet-war/data/planet-war.sqlite` |

Run `npm start` from the repository root. Use one running app instance backed by the SQLite file. On AWS, an EC2 instance with a persistent EBS volume is one option.

## Source

- `pages/` and `static/` contain the frontend, combat animation, fonts, and art.
- `game/` contains account, room, and battle handlers.
- `migrations/` contains the database schema.
- `server.mjs` starts the web server and connects it to SQLite.
- `build.mjs` bundles the frontend and shared combat rules.

The homepage planet is adapted from [Deep-Fold's Pixel Planet Generator](https://deep-fold.itch.io/pixel-planet-generator) under the [retained MIT license](static/art/deep-fold-license.txt). Fleet archive geometry comes from [Shipyard](https://exoticspices.github.io/shipyard/).
