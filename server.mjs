import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { handleRequest } from "./dist/server/index.js";

const port = Number(process.env.PORT ?? 3000);
const origin = new URL(process.env.PUBLIC_URL ?? `http://localhost:${port}`)
  .origin;
const databasePath = process.env.DATABASE_PATH ?? "data/planet-war.sqlite";
mkdirSync(dirname(databasePath), { recursive: true });
const sqlite = new DatabaseSync(databasePath, {
  enableForeignKeyConstraints: true,
});
sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");
sqlite.exec(
  "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)",
);

function transaction(work) {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    sqlite.exec("COMMIT");
    return result;
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

const migrations = new URL("./drizzle/", import.meta.url);
transaction(() => {
  const applied = sqlite.prepare(
    "SELECT 1 FROM schema_migrations WHERE name = ?",
  );
  const record = sqlite.prepare("INSERT INTO schema_migrations VALUES (?)");
  for (const name of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    if (applied.get(name)) continue;
    sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
    record.run(name);
  }
});

const database = {
  prepare(sql) {
    const statement = sqlite.prepare(sql);
    return {
      bind(...params) {
        return {
          first: () => statement.get(...params),
          all: () => ({ results: statement.all(...params) }),
          run: () => statement.run(...params),
        };
      },
    };
  },
  batch(statements) {
    return transaction(() => statements.map((statement) => statement.run()));
  },
};

createServer(async (incoming, outgoing) => {
  const { method, url } = incoming;
  if (!url?.startsWith("/") || (method !== "GET" && method !== "POST")) {
    outgoing.writeHead(400).end();
    return;
  }

  try {
    let body;
    if (method === "POST") {
      let size = 0;
      const chunks = [];
      for await (const chunk of incoming.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > 32768) {
          outgoing.writeHead(413, { Connection: "close" }).end();
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks, size);
    }
    const request = new Request(origin + url, {
      method,
      headers: incoming.headers,
      body,
    });
    const result = await handleRequest(
      request,
      database,
      incoming.socket.remoteAddress ?? "unknown",
    );
    outgoing.writeHead(result.status, Object.fromEntries(result.headers));
    outgoing.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(500).end("Could not complete that request.");
  }
}).listen(port, process.env.HOST ?? "127.0.0.1", () => {
  console.log(`Planet War is listening on port ${port}`);
});
