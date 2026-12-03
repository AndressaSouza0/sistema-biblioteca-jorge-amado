CREATE TABLE IF NOT EXISTS renovacoes (
    id                   BIGSERIAL PRIMARY KEY,
    emprestimo_id        UUID NOT NULL REFERENCES emprestimos(id) ON DELETE CASCADE,
    data_prevista_atual  DATE NOT NULL,
    nova_data_prevista   DATE NOT NULL,
    status               TEXT NOT NULL DEFAULT 'Pendente',  -- Pendente | Aprovada | Recusada
    respondido_por       TEXT,
    respondido_em        TIMESTAMPTZ,
    created_at           TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_renovacao_pendente
    ON renovacoes (emprestimo_id) WHERE status = 'Pendente';

ALTER TABLE renovacoes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Permitir tudo para anon" ON renovacoes
    FOR ALL USING (true) WITH CHECK (true);
