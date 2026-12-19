CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  business text,
  interest text NOT NULL CHECK (interest IN ('seen', 'organised', 'automated', 'unsure')),
  message text NOT NULL,
  contact text NOT NULL,
  contact_type text NOT NULL CHECK (contact_type IN ('email', 'phone')),
  ip_hash text NOT NULL,
  user_agent text,
  email_status text NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending', 'sent', 'failed'))
);

CREATE INDEX IF NOT EXISTS leads_ip_hash_created_at_idx ON leads (ip_hash, created_at);
