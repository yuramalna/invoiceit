import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import express from 'express';

const port = Number(process.env.PORT || 4174);
const dataDirectory = resolve(process.env.HOURS_DATA_DIR || '.data');
const databasePath = join(dataDirectory, 'hours.sqlite');
const distDirectory = resolve('dist');
const sessionCookie = 'hours_session';
const configuredSessionDays = Number(process.env.HOURS_SESSION_DAYS || 30);
const sessionDays = Number.isFinite(configuredSessionDays)
  ? Math.min(365, Math.max(1, configuredSessionDays))
  : 30;
const sessionDurationMs = sessionDays * 24 * 60 * 60 * 1000;
const scryptAsync = promisify(scryptCallback);

mkdirSync(dirname(databasePath), { recursive: true });

const database = new Database(databasePath);
database.pragma('journal_mode = WAL');
database.pragma('foreign_keys = ON');
database.pragma('busy_timeout = 5000');
database.exec(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    revision INTEGER NOT NULL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  INSERT OR IGNORE INTO schema_migrations (version, applied_at)
  VALUES (1, datetime('now'));

  CREATE TABLE IF NOT EXISTS auth_users (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS auth_sessions_expires_at
  ON auth_sessions(expires_at);

  INSERT OR IGNORE INTO schema_migrations (version, applied_at)
  VALUES (2, datetime('now'));
`);

const readState = database.prepare(
  'SELECT revision, payload, updated_at AS updatedAt FROM app_state WHERE id = 1',
);
const insertState = database.prepare(
  'INSERT INTO app_state (id, revision, payload, updated_at) VALUES (1, 1, ?, ?)',
);
const updateState = database.prepare(
  'UPDATE app_state SET revision = ?, payload = ?, updated_at = ? WHERE id = 1 AND revision = ?',
);
const readAuthUser = database.prepare(
  'SELECT id, username, password_salt AS passwordSalt, password_hash AS passwordHash FROM auth_users WHERE id = 1',
);
const insertAuthUser = database.prepare(`
  INSERT INTO auth_users (id, username, password_salt, password_hash, created_at, updated_at)
  VALUES (1, ?, ?, ?, ?, ?)
`);
const updateAuthPassword = database.prepare(`
  UPDATE auth_users
  SET password_salt = ?, password_hash = ?, updated_at = ?
  WHERE id = 1
`);
const insertSession = database.prepare(`
  INSERT INTO auth_sessions (user_id, token_hash, created_at, last_seen_at, expires_at)
  VALUES (1, ?, ?, ?, ?)
`);
const readSessionUser = database.prepare(`
  SELECT u.id, u.username, s.token_hash AS tokenHash, s.last_seen_at AS lastSeenAt
  FROM auth_sessions s
  JOIN auth_users u ON u.id = s.user_id
  WHERE s.token_hash = ? AND s.expires_at > ?
`);
const touchSession = database.prepare(
  'UPDATE auth_sessions SET last_seen_at = ? WHERE token_hash = ?',
);
const deleteSession = database.prepare(
  'DELETE FROM auth_sessions WHERE token_hash = ?',
);
const deleteAllSessions = database.prepare(
  'DELETE FROM auth_sessions WHERE user_id = 1',
);
const deleteExpiredSessions = database.prepare(
  'DELETE FROM auth_sessions WHERE expires_at <= ?',
);

function hashToken(value) {
  return createHash('sha256').update(value).digest('hex');
}

async function passwordDigest(password, salt) {
  const derived = await scryptAsync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 32 * 1024 * 1024,
  });
  return Buffer.from(derived).toString('hex');
}

async function createPasswordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: await passwordDigest(password, salt) };
}

async function passwordMatches(password, user) {
  const candidate = Buffer.from(await passwordDigest(password, user.passwordSalt), 'hex');
  const expected = Buffer.from(user.passwordHash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function credentialProblem(username, password) {
  if (!/^[\p{L}\p{N}._-]{3,64}$/u.test(username)) {
    return 'Username must be 3–64 characters using letters, numbers, dots, underscores, or hyphens.';
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 128) {
    return 'Password must be between 10 and 128 characters.';
  }
  return '';
}

function cookies(request) {
  return (request.get('cookie') || '').split(';').reduce((result, pair) => {
    const separator = pair.indexOf('=');
    if (separator < 0) return result;
    const key = pair.slice(0, separator).trim();
    const rawValue = pair.slice(separator + 1).trim();
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
    return result;
  }, {});
}

function sessionToken(request) {
  return cookies(request)[sessionCookie] || '';
}

function setSessionCookie(request, response, token) {
  response.cookie(sessionCookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.secure,
    maxAge: sessionDurationMs,
    path: '/',
  });
}

function clearSessionCookie(request, response) {
  response.clearCookie(sessionCookie, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.secure,
    path: '/',
  });
}

function issueSession(request, response) {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionDurationMs);
  deleteExpiredSessions.run(now.toISOString());
  insertSession.run(
    hashToken(token),
    now.toISOString(),
    now.toISOString(),
    expiresAt.toISOString(),
  );
  setSessionCookie(request, response, token);
}

function authenticatedUser(request) {
  const token = sessionToken(request);
  if (!token) return null;
  const now = new Date();
  const user = readSessionUser.get(hashToken(token), now.toISOString());
  if (!user) return null;
  if (now.getTime() - new Date(user.lastSeenAt).getTime() > 24 * 60 * 60 * 1000) {
    touchSession.run(now.toISOString(), user.tokenHash);
  }
  return user;
}

function authenticate(request, response, next) {
  if (!readAuthUser.get()) {
    response.status(428).json({
      error: 'setup_required',
      message: 'Create the first Hours account before opening the ledger.',
    });
    return;
  }
  const user = authenticatedUser(request);
  if (!user) {
    response.status(401).json({
      error: 'authentication_required',
      message: 'Sign in to open this Hours ledger.',
    });
    return;
  }
  request.auth = user;
  next();
}

function parseRecord(record) {
  if (!record) return null;
  return {
    revision: record.revision,
    updatedAt: record.updatedAt,
    state: JSON.parse(record.payload),
  };
}

function validateState(state) {
  if (!state || typeof state !== 'object') return 'State must be an object.';
  for (const key of ['clients', 'entries', 'invoices', 'settings']) {
    if (key === 'settings' ? typeof state[key] !== 'object' : !Array.isArray(state[key])) {
      return `State field "${key}" has the wrong shape.`;
    }
  }
  return null;
}

const writeState = database.transaction((state, expectedRevision) => {
  const current = readState.get();
  const updatedAt = new Date().toISOString();
  const payload = JSON.stringify(state);

  if (!current) {
    if (expectedRevision !== 0) return { conflict: true, current: null };
    insertState.run(payload, updatedAt);
    return { revision: 1, updatedAt };
  }

  if (current.revision !== expectedRevision) {
    return { conflict: true, current: parseRecord(current) };
  }

  const nextRevision = current.revision + 1;
  const result = updateState.run(nextRevision, payload, updatedAt, current.revision);
  if (result.changes !== 1) {
    return { conflict: true, current: parseRecord(readState.get()) };
  }
  return { revision: nextRevision, updatedAt };
});

const appendEntry = database.transaction((entry) => {
  const current = parseRecord(readState.get());
  if (!current) return { missing: true };
  if (!entry?.id || !entry?.clientId || !entry?.projectId || !entry?.task) {
    return { invalid: true };
  }
  if (current.state.entries.some((item) => item.id === entry.id)) {
    return { duplicate: true, revision: current.revision };
  }
  const nextState = {
    ...current.state,
    entries: [entry, ...current.state.entries],
  };
  return writeState(nextState, current.revision);
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_request, response) => {
  response.type('text/plain').send('ok\n');
});

app.use('/api/auth', (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/auth/status', (request, response) => {
  const account = readAuthUser.get();
  const user = account ? authenticatedUser(request) : null;
  response.json({
    setupRequired: !account,
    authenticated: Boolean(user),
    username: user?.username || '',
  });
});

app.post('/api/auth/setup', async (request, response) => {
  if (readAuthUser.get()) {
    response.status(409).json({
      error: 'account_exists',
      message: 'This Hours instance already has an account. Sign in instead.',
    });
    return;
  }
  const username = String(request.body?.username || '').trim();
  const password = request.body?.password;
  const problem = credentialProblem(username, password);
  if (problem) {
    response.status(400).json({ error: 'invalid_credentials', message: problem });
    return;
  }
  const passwordRecord = await createPasswordRecord(password);
  const now = new Date().toISOString();
  try {
    insertAuthUser.run(username, passwordRecord.salt, passwordRecord.hash, now, now);
  } catch (error) {
    if (String(error?.code || '').startsWith('SQLITE_CONSTRAINT')) {
      response.status(409).json({
        error: 'account_exists',
        message: 'This Hours instance already has an account. Sign in instead.',
      });
      return;
    }
    throw error;
  }
  issueSession(request, response);
  response.status(201).json({ authenticated: true, username });
});

const loginAttempts = new Map();
const loginWindowMs = 5 * 60 * 1000;
const maxLoginAttempts = 5;

app.post('/api/auth/login', async (request, response) => {
  const account = readAuthUser.get();
  if (!account) {
    response.status(428).json({
      error: 'setup_required',
      message: 'Create the first Hours account before signing in.',
    });
    return;
  }
  const key = request.ip || 'local';
  const attempt = loginAttempts.get(key);
  const now = Date.now();
  if (attempt?.count >= maxLoginAttempts && now - attempt.startedAt < loginWindowMs) {
    response.status(429).json({
      error: 'too_many_attempts',
      message: 'Too many sign-in attempts. Wait five minutes and try again.',
    });
    return;
  }
  if (attempt && now - attempt.startedAt >= loginWindowMs) loginAttempts.delete(key);
  const username = String(request.body?.username || '').trim();
  const password = String(request.body?.password || '');
  const usernameMatches = username.localeCompare(account.username, undefined, { sensitivity: 'accent' }) === 0;
  const passwordIsValid = await passwordMatches(password, account);
  const valid = usernameMatches && passwordIsValid;
  if (!valid) {
    const current = loginAttempts.get(key);
    loginAttempts.set(key, current
      ? { ...current, count: current.count + 1 }
      : { count: 1, startedAt: now });
    response.status(401).json({
      error: 'invalid_credentials',
      message: 'The username or password is incorrect.',
    });
    return;
  }
  loginAttempts.delete(key);
  issueSession(request, response);
  response.json({ authenticated: true, username: account.username });
});

app.post('/api/auth/logout', (request, response) => {
  const token = sessionToken(request);
  if (token) deleteSession.run(hashToken(token));
  clearSessionCookie(request, response);
  response.status(204).end();
});

app.post('/api/auth/password', authenticate, async (request, response) => {
  const currentPassword = String(request.body?.currentPassword || '');
  const nextPassword = String(request.body?.nextPassword || '');
  const account = readAuthUser.get();
  if (!await passwordMatches(currentPassword, account)) {
    response.status(401).json({
      error: 'invalid_password',
      message: 'The current password is incorrect.',
    });
    return;
  }
  const problem = credentialProblem(account.username, nextPassword);
  if (problem) {
    response.status(400).json({ error: 'invalid_password', message: problem });
    return;
  }
  const passwordRecord = await createPasswordRecord(nextPassword);
  const now = new Date().toISOString();
  const changePassword = database.transaction(() => {
    updateAuthPassword.run(passwordRecord.salt, passwordRecord.hash, now);
    deleteAllSessions.run();
  });
  changePassword();
  issueSession(request, response);
  response.json({ authenticated: true, username: account.username });
});

app.use('/api', authenticate);
app.use('/api', (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/meta', (_request, response) => {
  const state = readState.get();
  const account = readAuthUser.get();
  response.json({
    storage: 'sqlite',
    revision: state?.revision || 0,
    updatedAt: state?.updatedAt || null,
    authentication: 'account',
    username: account?.username || '',
  });
});

app.get('/api/state', (_request, response) => {
  const state = parseRecord(readState.get());
  if (!state) {
    response.status(404).json({ error: 'state_not_initialized' });
    return;
  }
  response.json(state);
});

app.put('/api/state', (request, response) => {
  const validationError = validateState(request.body?.state);
  if (validationError) {
    response.status(400).json({ error: 'invalid_state', message: validationError });
    return;
  }
  const expectedRevision = Number(request.body?.revision);
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    response.status(400).json({
      error: 'invalid_revision',
      message: 'Revision must be a non-negative integer.',
    });
    return;
  }
  const result = writeState(request.body.state, expectedRevision);
  if (result.conflict) {
    response.status(409).json({
      error: 'revision_conflict',
      message: 'Hours changed in another session. Reload the latest data before saving.',
      current: result.current,
    });
    return;
  }
  response.json(result);
});

app.post('/api/entries', (request, response) => {
  const result = appendEntry(request.body);
  if (result.missing) {
    response.status(409).json({ error: 'state_not_initialized' });
    return;
  }
  if (result.invalid) {
    response.status(400).json({
      error: 'invalid_entry',
      message: 'An entry needs an id, client, project, and task.',
    });
    return;
  }
  if (result.duplicate) {
    response.status(200).json({ revision: result.revision, duplicate: true });
    return;
  }
  response.status(201).json(result);
});

app.get('/api/export', (_request, response) => {
  const state = parseRecord(readState.get());
  if (!state) {
    response.status(404).json({ error: 'state_not_initialized' });
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  response
    .attachment(`hours-backup-${stamp}.json`)
    .json(state);
});

if (existsSync(distDirectory)) {
  app.use(express.static(distDirectory, {
    immutable: true,
    maxAge: '7d',
    index: false,
  }));
  app.get('*path', (_request, response) => {
    response.sendFile(join(distDirectory, 'index.html'));
  });
}

const server = app.listen(port, '0.0.0.0', () => {
  const authMode = readAuthUser.get() ? 'account protected' : 'account setup required';
  console.log(`Hours API listening on http://0.0.0.0:${port} · ${authMode}`);
  console.log(`SQLite: ${databasePath}`);
});

function shutdown() {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
