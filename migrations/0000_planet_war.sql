CREATE TABLE games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  owner TEXT NOT NULL,
  rival TEXT,
  phase TEXT NOT NULL DEFAULT 'waiting',
  turn INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  winner TEXT,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX games_owner ON games(owner, phase);
--> statement-breakpoint
CREATE INDEX games_rival ON games(rival, phase);
