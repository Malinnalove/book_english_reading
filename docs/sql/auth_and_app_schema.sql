-- Auth.js tables (SQLite / Turso)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  email TEXT UNIQUE,
  email_verified INTEGER,
  image TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);

CREATE TABLE IF NOT EXISTS accounts (
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  refresh_token TEXT,
  access_token TEXT,
  expires_at INTEGER,
  token_type TEXT,
  scope TEXT,
  id_token TEXT,
  session_state TEXT,
  PRIMARY KEY (provider, provider_account_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
  session_token TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  expires INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS verification_tokens (
  identifier TEXT NOT NULL,
  token TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (identifier, token)
);

CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS user_credentials (
  user_id TEXT PRIMARY KEY NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Reader app tables
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  cover TEXT,
  type TEXT NOT NULL CHECK(type IN ('pdf', 'epub')),
  progress REAL NOT NULL DEFAULT 0,
  current_page INTEGER,
  current_cfi TEXT,
  added_at INTEGER NOT NULL,
  last_read_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_books_user_last_read ON books(user_id, last_read_at DESC);

CREATE TABLE IF NOT EXISTS saved_words (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  word TEXT NOT NULL,
  translation TEXT,
  context TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saved_words_user_book ON saved_words(user_id, book_id);
CREATE INDEX IF NOT EXISTS idx_saved_words_user_saved_at ON saved_words(user_id, saved_at DESC);

CREATE TABLE IF NOT EXISTS saved_sentences (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  sentence TEXT NOT NULL,
  note TEXT,
  saved_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saved_sentences_user_book ON saved_sentences(user_id, book_id);
CREATE INDEX IF NOT EXISTS idx_saved_sentences_user_saved_at ON saved_sentences(user_id, saved_at DESC);

CREATE TABLE IF NOT EXISTS highlights (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  text TEXT NOT NULL,
  note TEXT,
  color TEXT NOT NULL CHECK(color IN ('yellow', 'blue', 'pink', 'green')),
  cfi_range TEXT,
  page INTEGER,
  saved_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_highlights_user_book ON highlights(user_id, book_id);
CREATE INDEX IF NOT EXISTS idx_highlights_user_saved_at ON highlights(user_id, saved_at DESC);

-- Optional migration guard table (for one-time bootstrap upload)
CREATE TABLE IF NOT EXISTS migration_logs (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  client_migration_id TEXT NOT NULL,
  imported_words INTEGER NOT NULL DEFAULT 0,
  imported_sentences INTEGER NOT NULL DEFAULT 0,
  imported_highlights INTEGER NOT NULL DEFAULT 0,
  imported_books INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  UNIQUE(user_id, client_migration_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
