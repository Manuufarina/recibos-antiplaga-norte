export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  cuil text UNIQUE NOT NULL,
  role text NOT NULL,
  nombre text NOT NULL,
  apellido text NOT NULL,
  email text,
  legajo text,
  puesto text,
  fecha_ingreso text,
  password_hash text,
  must_change boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  adhesion_at timestamptz,
  adhesion_ip text,
  failed_attempts int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL,
  kind text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE TABLE IF NOT EXISTS files (
  id text PRIMARY KEY,
  name text,
  size int NOT NULL,
  sha256 text NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS batches (
  id text PRIMARY KEY,
  tipo text NOT NULL,
  periodo text,
  file_id text NOT NULL,
  paginas int NOT NULL,
  status text NOT NULL DEFAULT 'borrador',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE TABLE IF NOT EXISTS documents (
  id text PRIMARY KEY,
  batch_id text,
  tipo text NOT NULL,
  categoria text,
  titulo text NOT NULL,
  periodo text,
  user_id text,
  cuil_detectado text,
  pagina int,
  file_id text NOT NULL,
  original_sha256 text NOT NULL,
  requiere_firma boolean NOT NULL DEFAULT true,
  status text NOT NULL,
  signed_file_id text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  viewed_at timestamptz,
  signed_at timestamptz,
  last_reminder_at timestamptz,
  anulado_motivo text
);
CREATE INDEX IF NOT EXISTS documents_user_idx ON documents (user_id, status);
CREATE INDEX IF NOT EXISTS documents_batch_idx ON documents (batch_id);
CREATE TABLE IF NOT EXISTS signatures (
  id text PRIMARY KEY,
  document_id text UNIQUE NOT NULL,
  user_id text NOT NULL,
  conformidad text NOT NULL,
  observacion text,
  firma_png bytea NOT NULL,
  ip text,
  user_agent text,
  codigo text UNIQUE NOT NULL,
  original_sha256 text NOT NULL,
  signed_sha256 text NOT NULL,
  signed_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS otps (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  document_id text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit (
  seq serial PRIMARY KEY,
  at text NOT NULL,
  user_id text,
  actor text,
  action text NOT NULL,
  entity text,
  entity_id text,
  ip text,
  user_agent text,
  detail text,
  prev_hash text NOT NULL,
  hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS uploads (
  id text NOT NULL,
  idx int NOT NULL,
  data bytea NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, idx)
);
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text
);
CREATE TABLE IF NOT EXISTS emails (
  id text PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  to_addr text,
  subject text,
  body text,
  status text,
  error text
);
`;
