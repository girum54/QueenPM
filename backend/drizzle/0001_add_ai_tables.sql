-- Mirror of migration for drizzle tracking
-- Migration: add ai_tool_calls and ai_action_confirmations
CREATE TABLE IF NOT EXISTS ai_tool_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool text NOT NULL,
  acting_user_id text,
  args text,
  result text,
  origin_channel_id uuid,
  created_at timestamp without time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_action_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  tool text NOT NULL,
  acting_user_id text,
  args text,
  used boolean DEFAULT false NOT NULL,
  expires_at timestamp without time zone,
  created_at timestamp without time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_action_confirmations_token ON ai_action_confirmations(token);
