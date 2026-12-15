const SESSION_SECONDS = 7 * 86400;
const hexString = (bytes) =>
  Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
const hexBytes = (value) =>
  Uint8Array.from(value.match(/../g), (byte) => parseInt(byte, 16));
const entropy = (length) =>
  hexString(crypto.getRandomValues(new Uint8Array(length)));
const encodeUtf8 = (value) => new TextEncoder().encode(value);
const tokenDigest = async (token) =>
  hexString(await crypto.subtle.digest("SHA-256", encodeUtf8(token)));
const epochSeconds = () => Math.floor(Date.now() / 1000);

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encodeUtf8(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: hexBytes(salt),
      iterations: 100000,
    },
    key,
    256,
  );
  return hexString(bits);
}

function equalDigest(a, b) {
  let different = a.length ^ b.length;
  for (let i = 0; i < a.length; i++)
    different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}

function sessionToken(request) {
  return request.headers
    .get("Cookie")
    ?.match(/(?:^|;\s*)__Host-pwar=([0-9a-f]{64})(?:;|$)/)?.[1];
}

async function accountSession(request, db) {
  const token = sessionToken(request);
  if (!token) return null;
  return db
    .prepare(
      "SELECT a.id, a.username FROM sessions s JOIN accounts a ON s.account_id = a.id WHERE s.token_hash = ? AND s.expires > ?",
    )
    .bind(await tokenDigest(token), epochSeconds())
    .first();
}

async function limitAuthentication(db, ip) {
  const key = await tokenDigest("planet-war-auth:" + ip);
  const now = epochSeconds();
  const row = await db
    .prepare(
      `INSERT INTO auth_attempts VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET
    attempts = CASE WHEN expires <= ? THEN 1 ELSE attempts+1 END,
    expires = CASE WHEN expires <= ? THEN excluded.expires ELSE expires END
    RETURNING attempts`,
    )
    .bind(key, now + 300, now, now)
    .first();
  if (row.attempts > 18)
    throw new RequestError(
      "Too many attempts. Try again in five minutes.",
      429,
    );
}

async function authenticate(db, body, signup, clientAddress) {
  const username =
    typeof body.username === "string" ? body.username.trim() : "";
  const password = body.password;
  if (
    !/^[A-Za-z0-9_-]{3,22}$/.test(username) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  ) {
    throw new RequestError(
      "Use a 3–22 character username and a 10–128 character password.",
    );
  }
  await limitAuthentication(db, clientAddress);
  let account;
  if (signup) {
    const salt = entropy(16),
      id = entropy(32);
    account = await db
      .prepare(
        "INSERT INTO accounts VALUES (?, ?, ?, ?) ON CONFLICT(username) DO NOTHING RETURNING id, username",
      )
      .bind(id, username, salt, await passwordHash(password, salt))
      .first();
    if (!account) throw new RequestError("That username is taken.", 409);
  } else {
    account = await db
      .prepare("SELECT * FROM accounts WHERE username = ?")
      .bind(username)
      .first();
    const computed = await passwordHash(
      password,
      account ? account.salt : "00000000000000000000000000000000",
    );
    if (!account || !equalDigest(computed, account.password_hash)) {
      throw new RequestError("Username or password is incorrect.", 401);
    }
  }
  const token = entropy(32);
  const now = epochSeconds();
  await db.batch([
    db.prepare("DELETE FROM auth_attempts WHERE expires <= ?").bind(now),
    db.prepare("DELETE FROM sessions WHERE expires <= ?").bind(now),
    db
      .prepare("INSERT INTO sessions VALUES (?, ?, ?)")
      .bind(await tokenDigest(token), account.id, now + SESSION_SECONDS),
  ]);
  const response = json({ username: account.username });
  response.headers.set(
    "Set-Cookie",
    `__Host-pwar=${token}; Path=/; Max-Age=${SESSION_SECONDS}; Secure; HttpOnly; SameSite=Lax`,
  );
  return response;
}

async function endSession(request, db) {
  const token = sessionToken(request);
  if (token)
    await db
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await tokenDigest(token))
      .run();
  const response = json({ ok: true });
  response.headers.set(
    "Set-Cookie",
    "__Host-pwar=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
  );
  return response;
}
