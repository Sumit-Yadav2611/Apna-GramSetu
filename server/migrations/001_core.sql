CREATE TABLE IF NOT EXISTS panchayat (
  id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, district TEXT NOT NULL, state TEXT NOT NULL, wards INTEGER NOT NULL CHECK(wards BETWEEN 1 AND 100), updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS staff (
 email TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('ward_member','admin')), ward TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS complaints (
 id TEXT PRIMARY KEY, resident_id TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, ward TEXT NOT NULL, location TEXT NOT NULL, description TEXT NOT NULL, priority TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('Pending','In Progress','Resolved')), photo TEXT, repair_photo TEXT, lat DOUBLE PRECISION, lng DOUBLE PRECISION, history TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS complaints_ward_status ON complaints(ward,status);
CREATE TABLE IF NOT EXISTS funds (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, ward TEXT NOT NULL, source TEXT NOT NULL, reference TEXT NOT NULL, description TEXT NOT NULL, allocated INTEGER NOT NULL CHECK(allocated>0), spent INTEGER NOT NULL CHECK(spent>=0 AND spent<=allocated), status TEXT NOT NULL CHECK(status IN ('Pending','In Progress','Resolved')), updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fund_audit (
 id TEXT PRIMARY KEY, fund_id TEXT NOT NULL, actor_id TEXT NOT NULL, previous_data TEXT, new_data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS maintenance_costs (
 id TEXT PRIMARY KEY, fund_id TEXT NOT NULL REFERENCES funds(id), complaint_id TEXT REFERENCES complaints(id), title TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), expense_date TEXT NOT NULL, reference TEXT NOT NULL, note TEXT NOT NULL, actor_id TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS maintenance_fund_idx ON maintenance_costs(fund_id);
CREATE TABLE IF NOT EXISTS community_posts (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('meeting','notice')), title TEXT NOT NULL, body TEXT NOT NULL, audience TEXT NOT NULL CHECK(audience IN ('everyone','staff')), priority TEXT NOT NULL CHECK(priority IN ('normal','important')), meeting_at TEXT, venue TEXT, state TEXT NOT NULL DEFAULT 'published' CHECK(state IN ('published','cancelled','archived')), actor_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_published_idx ON community_posts(state,audience,created_at);

CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_login_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS oauth_states (
 state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL, nonce TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_expiry_idx ON oauth_states(expires_at);
