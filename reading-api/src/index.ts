import { createClient, type Client } from '@libsql/client/web';

interface RuntimeEnv {
  AUTH_SECRET?: string;
  AUTH_TRUST_HOST?: string;
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL?: string;
  CORS_ORIGIN?: string;
}

interface DeepSeekErrorBody {
  error?: {
    message?: string;
  };
}

interface DeepSeekChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

interface AuthRegisterBody {
  email?: string;
  password?: string;
  name?: string;
}

interface AuthLoginBody {
  email?: string;
  password?: string;
}

interface SentenceTranslateBody {
  sentence?: string;
}

interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

interface AuthSession {
  token: string;
  user: AuthUser;
}

interface SessionRow {
  user_id: string;
  email: string;
  name: string | null;
  expires: number;
}

interface LoginRow {
  user_id: string;
  email: string;
  name: string | null;
  password_hash: string;
  salt: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 100_000;
const PASSWORD_HASH_BITS = 256;
const PASSWORD_MIN_LENGTH = 6;

function corsHeaders(request: Request, env: RuntimeEnv): HeadersInit {
  const requestOrigin = request.headers.get('origin') || '*';
  const configuredOrigins = (env.CORS_ORIGIN?.trim() || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const isLocalOrigin = (origin: string): boolean =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  let allowedOrigin = requestOrigin;
  if (configuredOrigins.length > 0) {
    if (configuredOrigins.includes('*')) {
      allowedOrigin = requestOrigin;
    } else if (requestOrigin !== '*' && (configuredOrigins.includes(requestOrigin) || isLocalOrigin(requestOrigin))) {
      allowedOrigin = requestOrigin;
    } else {
      allowedOrigin = configuredOrigins[0];
    }
  }

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function jsonResponse(
  request: Request,
  env: RuntimeEnv,
  status: number,
  payload: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(request, env),
    },
  });
}

function normalizeModelOutput(content: string): string {
  return content
    .replace(/^```[\w-]*\s*/i, '')
    .replace(/```$/i, '')
    .replace(/^翻译[:：]\s*/i, '')
    .trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function createRandomBase64(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

function createSessionToken(): string {
  return createRandomBase64(48).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function hashPassword(password: string, saltBase64: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: base64ToBytes(saltBase64),
      iterations: PASSWORD_ITERATIONS,
    },
    key,
    PASSWORD_HASH_BITS
  );
  return bytesToBase64(new Uint8Array(bits));
}

async function verifyPassword(password: string, salt: string, expectedHash: string): Promise<boolean> {
  const computed = await hashPassword(password, salt);
  return computed === expectedHash;
}

function requireEnvValue(value: string | undefined, key: string): string {
  const trimmed = value?.trim() || '';
  if (!trimmed) {
    throw new Error(`Missing ${key}`);
  }
  return trimmed;
}

function getDbClient(env: RuntimeEnv): Client {
  const url = requireEnvValue(env.TURSO_DATABASE_URL, 'TURSO_DATABASE_URL');
  const authToken = requireEnvValue(env.TURSO_AUTH_TOKEN, 'TURSO_AUTH_TOKEN');
  return createClient({ url, authToken });
}

async function ensureCredentialTable(db: Client): Promise<void> {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS user_credentials (
      user_id TEXT PRIMARY KEY NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
}

async function createSession(db: Client, userId: string): Promise<string> {
  const token = createSessionToken();
  const expires = Date.now() + SESSION_TTL_MS;
  await db.execute({
    sql: 'INSERT INTO sessions (session_token, user_id, expires) VALUES (?, ?, ?)',
    args: [token, userId, expires],
  });
  return token;
}

function getBearerToken(request: Request): string {
  const authHeader = request.headers.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function getStringColumn(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

function getNullableStringColumn(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  return typeof value === 'string' ? value : null;
}

function getNumberColumn(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') return Number(value);
  return Number.NaN;
}

async function getSession(db: Client, token: string): Promise<SessionRow | null> {
  if (!token) return null;
  const result = await db.execute({
    sql: `
      SELECT s.user_id, s.expires, u.email, u.name
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.session_token = ?
      LIMIT 1
    `,
    args: [token],
  });

  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  return {
    user_id: getStringColumn(row, 'user_id'),
    email: getStringColumn(row, 'email'),
    name: getNullableStringColumn(row, 'name'),
    expires: getNumberColumn(row, 'expires'),
  };
}

async function requireAuthSession(request: Request, env: RuntimeEnv): Promise<AuthSession> {
  const token = getBearerToken(request);
  if (!token) {
    throw new Error('Unauthorized');
  }

  const db = getDbClient(env);
  const session = await getSession(db, token);
  if (!session || !session.user_id || !session.email) {
    throw new Error('Unauthorized');
  }

  if (!Number.isFinite(session.expires) || session.expires < Date.now()) {
    await db.execute({
      sql: 'DELETE FROM sessions WHERE session_token = ?',
      args: [token],
    });
    throw new Error('Session expired');
  }

  return {
    token,
    user: {
      id: session.user_id,
      email: session.email,
      name: session.name,
    },
  };
}

async function translateWithDeepSeek(text: string, env: RuntimeEnv): Promise<string> {
  const apiKey = env.DEEPSEEK_API_KEY?.trim() || '';
  if (!apiKey) {
    throw new Error('Missing DEEPSEEK_API_KEY');
  }

  const model = env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat';
  const baseUrl = (env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      stream: false,
      messages: [
        {
          role: 'system',
          content: 'You translate English sentences into concise natural Simplified Chinese. Output translation only.',
        },
        {
          role: 'user',
          content: text,
        },
      ],
    }),
  });

  if (!response.ok) {
    let message = `DeepSeek API request failed: ${response.status}`;
    try {
      const errorBody = (await response.json()) as DeepSeekErrorBody;
      if (errorBody.error?.message) {
        message = `DeepSeek API error: ${errorBody.error.message}`;
      }
    } catch {
      // Keep fallback message.
    }
    throw new Error(message);
  }

  const data = (await response.json()) as DeepSeekChatCompletionResponse;
  const content = data.choices?.[0]?.message?.content?.trim() || '';
  if (!content) {
    throw new Error('DeepSeek returned empty translation');
  }

  return normalizeModelOutput(content);
}

async function parseJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function handleRegister(request: Request, env: RuntimeEnv): Promise<Response> {
  const body = await parseJson<AuthRegisterBody>(request);
  if (!body) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Invalid JSON body' });
  }

  const email = body.email?.trim().toLowerCase() || '';
  const password = body.password?.trim() || '';
  const name = body.name?.trim() || null;

  if (!isValidEmail(email)) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Invalid email' });
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Password must be at least 6 characters' });
  }

  const db = getDbClient(env);
  await ensureCredentialTable(db);

  const existing = await db.execute({
    sql: 'SELECT id FROM users WHERE email = ? LIMIT 1',
    args: [email],
  });
  if (existing.rows.length > 0) {
    return jsonResponse(request, env, 409, { ok: false, message: 'Email already registered' });
  }

  const userId = crypto.randomUUID();
  const now = Date.now();
  const salt = createRandomBase64(16);
  const passwordHash = await hashPassword(password, salt);

  await db.batch(
    [
      {
        sql: 'INSERT INTO users (id, name, email, created_at) VALUES (?, ?, ?, ?)',
        args: [userId, name, email, now],
      },
      {
        sql: 'INSERT INTO user_credentials (user_id, password_hash, salt, created_at) VALUES (?, ?, ?, ?)',
        args: [userId, passwordHash, salt, now],
      },
    ],
    'write'
  );

  const token = await createSession(db, userId);
  return jsonResponse(request, env, 200, {
    ok: true,
    token,
    user: {
      id: userId,
      email,
      name,
    },
  });
}

async function handleLogin(request: Request, env: RuntimeEnv): Promise<Response> {
  const body = await parseJson<AuthLoginBody>(request);
  if (!body) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Invalid JSON body' });
  }

  const email = body.email?.trim().toLowerCase() || '';
  const password = body.password?.trim() || '';
  if (!email || !password) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Email and password are required' });
  }

  const db = getDbClient(env);
  await ensureCredentialTable(db);

  const result = await db.execute({
    sql: `
      SELECT u.id AS user_id, u.email, u.name, c.password_hash, c.salt
      FROM users u
      JOIN user_credentials c ON c.user_id = u.id
      WHERE u.email = ?
      LIMIT 1
    `,
    args: [email],
  });

  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    return jsonResponse(request, env, 401, { ok: false, message: 'Invalid email or password' });
  }

  const loginRow: LoginRow = {
    user_id: getStringColumn(row, 'user_id'),
    email: getStringColumn(row, 'email'),
    name: getNullableStringColumn(row, 'name'),
    password_hash: getStringColumn(row, 'password_hash'),
    salt: getStringColumn(row, 'salt'),
  };

  const valid = await verifyPassword(password, loginRow.salt, loginRow.password_hash);
  if (!valid) {
    return jsonResponse(request, env, 401, { ok: false, message: 'Invalid email or password' });
  }

  const token = await createSession(db, loginRow.user_id);
  return jsonResponse(request, env, 200, {
    ok: true,
    token,
    user: {
      id: loginRow.user_id,
      email: loginRow.email,
      name: loginRow.name,
    },
  });
}

async function handleLogout(request: Request, env: RuntimeEnv): Promise<Response> {
  const token = getBearerToken(request);
  if (token) {
    const db = getDbClient(env);
    await db.execute({
      sql: 'DELETE FROM sessions WHERE session_token = ?',
      args: [token],
    });
  }

  return jsonResponse(request, env, 200, { ok: true });
}

async function handleMe(request: Request, env: RuntimeEnv): Promise<Response> {
  try {
    const session = await requireAuthSession(request, env);
    return jsonResponse(request, env, 200, { ok: true, user: session.user });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized';
    return jsonResponse(request, env, 401, { ok: false, message });
  }
}

async function handleTranslateSentence(request: Request, env: RuntimeEnv): Promise<Response> {
  const body = await parseJson<SentenceTranslateBody>(request);
  if (!body) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Invalid JSON body' });
  }

  const sentence = body.sentence?.trim() || '';
  if (!sentence) {
    return jsonResponse(request, env, 400, { ok: false, message: 'Missing sentence' });
  }

  try {
    const translation = await translateWithDeepSeek(sentence, env);
    return jsonResponse(request, env, 200, { ok: true, translation });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sentence translation failed';
    return jsonResponse(request, env, 500, { ok: false, message });
  }
}

export default {
  async fetch(request: Request, env: RuntimeEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResponse(request, env, 200, {
        ok: true,
        service: 'reading-api',
        time: Date.now(),
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/register') {
      return handleRegister(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      return handleLogin(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
      return handleLogout(request, env);
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/me') {
      return handleMe(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/translate/sentence') {
      return handleTranslateSentence(request, env);
    }

    return jsonResponse(request, env, 404, { ok: false, message: 'Not Found' });
  },
} satisfies ExportedHandler<RuntimeEnv>;
