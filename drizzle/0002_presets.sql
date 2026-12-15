CREATE TABLE presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  family TEXT NOT NULL,
  traits TEXT NOT NULL,
  ships TEXT NOT NULL
);
CREATE INDEX presets_account ON presets(account_id);
