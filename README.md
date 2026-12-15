# Planet War v25 — server guide

This package contains the deployed source at commit ff2d630a819da930c8e59010a675261d90b7015d plus a local Node.js server adapter, npm commands and this guide. The live site runs a Worker with D1. Local development uses a separate SQLite database. No player records, passwords or deployment credentials are included.

## 1. Run your own copy

1. Extract the ZIP. Keep an untouched copy as a backup.
2. Install Node.js 24 LTS from https://nodejs.org/ with npm. Reopen your terminal.
3. Open the extracted planet-war folder in VS Code. Choose Terminal → New Terminal. Check that package.json is in this folder.
4. Run these commands one at a time. There are no packages to install.

   ```sh
   node --version
   npm test
   npm start
   ```

5. Open http://localhost:3000 in Chrome or Edge. Use localhost consistently so the login cookie and origin match. Create a local test account with a 3–22 character username (letters, numbers, underscore or hyphen) and a password of 10–128 characters. Use a different password from your real accounts.
6. Try solo play. For multiplayer use a second browser profile with another test account, host a room in one and join it in the other. Check deployment, combat, planetary strikes and trait limits.
7. Press Ctrl+C in the terminal to stop the server. Local progress stays in data/planet-war.sqlite. Back up the entire data folder while stopped before schema changes.

If npm is blocked by PowerShell, use npm.cmd or run node build.mjs followed by node test-rules.mjs and then node server.mjs. If port 3000 is busy, set PORT before starting (PowerShell `$env:PORT="3100"` or macOS/Linux `export PORT=3100`) and use that port in the browser.

## 2. Edit and test

| File | Purpose |
| --- | --- |
| worker/index.mjs | Server API, TURN_RULES, MOVE_MS, deployment validation, CPU, phase changes, planetary strikes and trait limits |
| worker/auth.mjs | Signup, login, password hashing and sessions |
| static/js/config.js | Ship families, costs, stats and traits shared by server and client |
| static/js/battle.js | Combat simulation and browser replay |
| static/js/main.js | Orders, client checks and match display |
| static/js/sprites.js, static/js/effects.js, static/hangar.js | Sprite loading, effects and hangar |
| static/assets/sprites/ | Delta and Halo PNG sheets and frame metadata |
| pages/ and static/ | HTML, visual styles and other browser code |
| drizzle/ | Numbered SQL migrations |
| server.mjs | Node HTTP and SQLite adapter for your own machine or host |
| build.mjs | Bundles the Worker and browser assets into dist/ |
| test-rules.mjs | Battle and multiplayer regression tests |

For example, to give new planets 40 HP, change planetHealth from 30 to 40 in TURN_RULES in worker/index.mjs. Search the project for 30 and update relevant help text and starting-health expectations in test-rules.mjs, including expected HP after damage. Leave unrelated values alone. Start a new match to see the change. Existing matches store their rules.

1. Stop the server. Edit source files and save. Never edit dist/ because every build regenerates it.
2. Keep server checks, browser limits, descriptions and tests consistent. For database changes add the next numbered SQL file, such as drizzle/0003_example.sql. Existing migrations run once.
3. Run npm test. Fix any failures before continuing. Run npm start, reload the browser and test a fresh game. Repeat after each edit.

## 3. Update the existing ChatGPT Site

1. Stop the local server. Make a copy of the project folder for sharing. Exclude data/, dist/, node_modules/, .git/, private keys, logs and any .env files. Keep .openai/hosting.json, which identifies the existing site, and all source and migration files. Show hidden files if needed.
2. Compress the copied folder to a ZIP. Upload it in this chat with the changes you want published and the URL https://planet-war-orbital-command.purple-vole-1531.chatgpt.site/ . Ask to compare with the latest site source, preserve newer changes, test and publish to the existing site.
3. Publishing requires site editor access. The hosted entry point is worker/index.mjs. Edits only to server.mjs affect the standalone Node server. The local database is never synced to D1.
4. After publishing, verify login and a new match. Keep the previous version for rollback. Reverting code does not reverse database migrations.

## 4. Optional self-hosting on a Linux server

Use a host with persistent disk, Node 24, a domain pointed at the host, and an HTTPS reverse proxy such as Caddy. Use a dedicated unprivileged account called planetwar. Keep source outside public web directories. Copy the project to /opt/planet-war and give the account write access to dist/ and /var/lib/planet-war. Run npm test from the project folder. Create a systemd service at /etc/systemd/system/planet-war.service, replacing game.example.com with your own domain.

```ini
[Unit]
Description=Planet War
After=network.target

[Service]
User=planetwar
WorkingDirectory=/opt/planet-war
Environment=PUBLIC_URL=https://game.example.com
Environment=DATABASE_PATH=/var/lib/planet-war/planet-war.sqlite
Environment=PORT=3000
ExecStart=/usr/bin/node server.mjs
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Check the Node path with command -v node and adjust ExecStart. Run node build.mjs before starting. Run sudo systemctl daemon-reload and sudo systemctl enable --now planet-war. Configure Caddy with this site block and reload it.

```
game.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Expose only HTTPS and HTTP for the website. Use the exact public HTTPS origin in PUBLIC_URL. The Node adapter uses the socket address for login throttling, so behind a proxy all visitors share the same limit. Configure trusted proxy handling and per-client throttling before opening signup to a wider audience. Use one Node process with this SQLite adapter.

For updates, back up the database while the service is stopped, copy the edited source, run npm test, restart with sudo systemctl restart planet-war and check sudo systemctl status planet-war. Keep the external database directory across releases. This deployment has separate accounts and matches from the ChatGPT Site.
