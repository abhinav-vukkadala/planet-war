# Planet War

Planet War is a browser strategy game. Choose Original, Delta, or Halo, select two different traits, then join a public room, invite a friend with a private code, or play solo. Save named presets containing your family, traits, and default Alpha/Beta allocations. Both players start with no ships. The server resolves each round and sends the battle log for animation.

Before confirming round 1, you can adjust your family, traits, and deployment. The family stays fixed afterward; later trait changes follow battlefield control limits. Presets are saved to your account.

The five traits are Reinforced Hulls, Evasive Pilots, Targeting Computers, First Strike, and Lean Frames. Players always equip two different traits. Opponent traits reveal when combat starts. After each attack turn, a battlefield counts as controlled only if it has at least one surviving friendly ship and no enemy ships. Exclusively holding zero, one, or both battlefields allows zero, one, or two optional trait switches. Changes stay hidden until the next battle.

Each round gives each player 20 energy shared across Alpha and Beta. Unused energy expires. Each battlefield holds up to 10 friendly ships, including survivors. Both players plan simultaneously for 60 seconds and can confirm early; timeout locks the latest valid saved plan.

Kamikaze attacks share that planning window and energy budget. Only ships on a battlefield exclusively controlled at the start of the round can attack the enemy homeworld. They deal their normal energy cost as damage and are lost. Lean Frames reduces an Original Cruiser's deployment cost to 4, but its kamikaze cost and damage stay at 5. Homeworlds start at 30 HP; simultaneous destruction is a draw.

Every surviving combat ship attacks once per round. Survivors keep their remaining HP and their battlefield. First Strike applies only when a new fight starts, and cancels if both sides have it. Trait changes preserve a surviving ship's health percentage when Reinforced Hulls is equipped or removed.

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

The homepage planet is adapted from [Deep-Fold's Pixel Planet Generator](https://deep-fold.itch.io/pixel-planet-generator) under the [retained MIT license](static/art/deep-fold-license.txt). Fleet Archive shows nine native attack previews with descriptions and current ship stats, based on the [attack concepts demo](https://claude.ai/artifact/MGcv9vP6d73pwcjQnhiCvD).
