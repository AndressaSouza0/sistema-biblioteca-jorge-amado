REVOKE ALL ON administradores FROM anon, authenticated;
REVOKE ALL ON reset_tokens    FROM anon, authenticated;

ALTER TABLE administradores ENABLE ROW LEVEL SECURITY;
ALTER TABLE reset_tokens    ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir tudo para anon" ON reset_tokens;
