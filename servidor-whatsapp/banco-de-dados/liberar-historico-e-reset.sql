CREATE TABLE IF NOT EXISTS historico_atividades (
    id             BIGSERIAL PRIMARY KEY,
    usuario_nome   TEXT,
    usuario_cargo  TEXT,
    acao           TEXT,
    descricao      TEXT,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reset_tokens (
    id          BIGSERIAL PRIMARY KEY,
    email       TEXT NOT NULL,
    token       TEXT NOT NULL UNIQUE,
    usado       BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE historico_atividades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir tudo para anon" ON historico_atividades;
CREATE POLICY "Permitir tudo para anon" ON historico_atividades
    FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE reset_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir tudo para anon" ON reset_tokens;
CREATE POLICY "Permitir tudo para anon" ON reset_tokens
    FOR ALL USING (true) WITH CHECK (true);
