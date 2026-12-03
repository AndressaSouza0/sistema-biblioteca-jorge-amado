CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TABLE IF NOT EXISTS sessoes (
    token      TEXT PRIMARY KEY,
    admin_id   BIGINT NOT NULL REFERENCES administradores(id) ON DELETE CASCADE,
    expira_em  TIMESTAMPTZ NOT NULL,
    criado_em  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE sessoes ENABLE ROW LEVEL SECURITY;  -- sem política: a chave pública não acessa
REVOKE ALL ON sessoes FROM anon, authenticated;

ALTER TABLE administradores ADD COLUMN IF NOT EXISTS convite_pendente BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE reset_tokens ADD COLUMN IF NOT EXISTS tentativas INT NOT NULL DEFAULT 0;
ALTER TABLE reset_tokens ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'redefinicao';

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'cargo_admin' AND typtype = 'e') THEN
        ALTER TYPE cargo_admin ADD VALUE IF NOT EXISTS 'auxiliar';
    END IF;
END $$;

DROP FUNCTION IF EXISTS listar_usuarios(TEXT);
DROP FUNCTION IF EXISTS salvar_usuario(TEXT, BIGINT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS salvar_usuario(TEXT, BIGINT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS alterar_ativo_usuario(TEXT, BIGINT, BOOLEAN);
DROP FUNCTION IF EXISTS excluir_usuario(TEXT, BIGINT);
DROP FUNCTION IF EXISTS criar_link_redefinicao(TEXT, TEXT);
DROP FUNCTION IF EXISTS criar_link_esqueci_senha(TEXT);
DROP FUNCTION IF EXISTS link_redefinicao_valido(TEXT);
DROP FUNCTION IF EXISTS confirmar_email_redefinicao(TEXT, TEXT);
DROP FUNCTION IF EXISTS redefinir_senha(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS dados_link_redefinicao(TEXT);
DROP FUNCTION IF EXISTS _novo_link(TEXT);
DROP FUNCTION IF EXISTS _admin_da_sessao(TEXT);
DROP FUNCTION IF EXISTS fazer_login(TEXT, TEXT);

CREATE OR REPLACE FUNCTION fazer_login(p_email TEXT, p_senha TEXT)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
    a administradores%ROWTYPE;
    novo_token TEXT;
BEGIN
    SELECT * INTO a FROM administradores
     WHERE lower(email) = lower(trim(p_email)) AND ativo = TRUE AND NOT convite_pendente
     LIMIT 1;

    IF NOT FOUND OR a.senha_hash IS NULL OR crypt(p_senha, a.senha_hash) <> a.senha_hash THEN
        RETURN NULL;  -- mesma resposta para e-mail ou senha errados
    END IF;

    DELETE FROM sessoes WHERE expira_em < NOW();
    novo_token := encode(gen_random_bytes(32), 'hex');
    INSERT INTO sessoes (token, admin_id, expira_em) VALUES (novo_token, a.id, NOW() + INTERVAL '12 hours');
    UPDATE administradores SET ultimo_acesso = NOW() WHERE id = a.id;

    RETURN json_build_object('id', a.id, 'nome', a.nome, 'email', a.email, 'cargo', a.cargo, 'token', novo_token);
END $$;

CREATE OR REPLACE FUNCTION _admin_da_sessao(p_token TEXT)
RETURNS administradores
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a administradores%ROWTYPE;
BEGIN
    SELECT adm.* INTO a FROM sessoes s JOIN administradores adm ON adm.id = s.admin_id
     WHERE s.token = p_token AND s.expira_em > NOW() AND adm.ativo = TRUE
       AND lower(adm.cargo::TEXT) = 'administrador';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'sessao_invalida' USING HINT = 'Faça login novamente como Administrador.';
    END IF;
    RETURN a;
END $$;

CREATE OR REPLACE FUNCTION _novo_link(p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE a administradores%ROWTYPE; novo TEXT;
BEGIN
    SELECT * INTO a FROM administradores WHERE lower(email) = lower(trim(p_email));
    IF NOT FOUND THEN RAISE EXCEPTION 'usuario_nao_encontrado'; END IF;
    novo := encode(gen_random_bytes(32), 'hex');
    INSERT INTO reset_tokens (email, token, expires_at, tipo)
    VALUES (lower(a.email), novo,
            NOW() + CASE WHEN a.convite_pendente THEN INTERVAL '7 days' ELSE INTERVAL '24 hours' END,
            CASE WHEN a.convite_pendente THEN 'convite' ELSE 'redefinicao' END);
    RETURN novo;
END $$;

REVOKE EXECUTE ON FUNCTION _admin_da_sessao(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _novo_link(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION listar_usuarios(p_token TEXT)
RETURNS TABLE (id BIGINT, nome TEXT, email TEXT, cargo TEXT, ativo BOOLEAN,
               convite_pendente BOOLEAN, ultimo_acesso TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
    PERFORM _admin_da_sessao(p_token);
    RETURN QUERY SELECT a.id::BIGINT, a.nome::TEXT, a.email::TEXT, a.cargo::TEXT, a.ativo,
                        a.convite_pendente, a.ultimo_acesso::TIMESTAMPTZ
                   FROM administradores a ORDER BY a.nome;
END $$;

CREATE OR REPLACE FUNCTION salvar_usuario(p_token TEXT, p_id BIGINT, p_nome TEXT, p_email TEXT, p_cargo TEXT)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_cargo administradores.cargo%TYPE;
BEGIN
    PERFORM _admin_da_sessao(p_token);
    IF length(trim(coalesce(p_nome, ''))) < 3 THEN RAISE EXCEPTION 'nome_invalido'; END IF;
    IF p_cargo NOT IN ('administrador', 'bibliotecario', 'auxiliar') THEN RAISE EXCEPTION 'cargo_invalido'; END IF;
    EXECUTE format('SELECT $1::%s', pg_typeof(v_cargo)) INTO v_cargo USING p_cargo;  -- texto → tipo da coluna

    IF p_id IS NULL THEN
        IF trim(coalesce(p_email, '')) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'email_invalido'; END IF;
        IF EXISTS (SELECT 1 FROM administradores WHERE lower(email) = lower(trim(p_email))) THEN
            RETURN json_build_object('resultado', 'email_duplicado');
        END IF;
        INSERT INTO administradores (nome, email, cargo, senha_hash, convite_pendente)
        VALUES (trim(p_nome), lower(trim(p_email)), v_cargo,
                crypt(encode(gen_random_bytes(24), 'hex'), gen_salt('bf', 10)), TRUE);
        RETURN json_build_object('resultado', 'ok', 'link', _novo_link(p_email));
    END IF;

    UPDATE administradores SET nome = trim(p_nome), cargo = v_cargo WHERE id = p_id;
    RETURN json_build_object('resultado', 'ok');
END $$;

CREATE OR REPLACE FUNCTION alterar_ativo_usuario(p_token TEXT, p_id BIGINT, p_ativo BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE eu administradores%ROWTYPE;
BEGIN
    eu := _admin_da_sessao(p_token);
    IF eu.id = p_id THEN RAISE EXCEPTION 'nao_pode_alterar_a_propria_conta'; END IF;
    UPDATE administradores SET ativo = p_ativo WHERE id = p_id;
    IF NOT p_ativo THEN DELETE FROM sessoes WHERE admin_id = p_id; END IF;
END $$;

CREATE OR REPLACE FUNCTION excluir_usuario(p_token TEXT, p_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE eu administradores%ROWTYPE;
BEGIN
    eu := _admin_da_sessao(p_token);
    IF eu.id = p_id THEN RAISE EXCEPTION 'nao_pode_excluir_a_propria_conta'; END IF;
    DELETE FROM administradores WHERE id = p_id;
END $$;

CREATE OR REPLACE FUNCTION criar_link_redefinicao(p_token TEXT, p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
    PERFORM _admin_da_sessao(p_token);
    RETURN _novo_link(p_email);
END $$;

CREATE OR REPLACE FUNCTION criar_link_esqueci_senha(p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM administradores WHERE lower(email) = lower(trim(p_email)) AND ativo = TRUE) THEN
        RETURN NULL;
    END IF;
    IF EXISTS (SELECT 1 FROM reset_tokens WHERE lower(email) = lower(trim(p_email))
                AND created_at > NOW() - INTERVAL '2 minutes') THEN
        RETURN NULL;
    END IF;
    RETURN _novo_link(p_email);
END $$;
REVOKE EXECUTE ON FUNCTION criar_link_esqueci_senha(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION criar_link_esqueci_senha(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION link_redefinicao_valido(p_link TEXT)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
    SELECT EXISTS (SELECT 1 FROM reset_tokens
                    WHERE token = p_link AND usado = FALSE AND expires_at > NOW());
$$;

CREATE OR REPLACE FUNCTION confirmar_email_redefinicao(p_link TEXT, p_email TEXT)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r reset_tokens%ROWTYPE; v_nome TEXT;
BEGIN
    SELECT * INTO r FROM reset_tokens WHERE token = p_link AND usado = FALSE AND expires_at > NOW();
    IF NOT FOUND THEN RETURN json_build_object('ok', FALSE, 'restantes', 0); END IF;

    IF lower(trim(p_email)) <> lower(trim(r.email)) THEN
        UPDATE reset_tokens SET tentativas = tentativas + 1,
                                usado = (tentativas + 1 >= 5)
         WHERE id = r.id;
        RETURN json_build_object('ok', FALSE, 'restantes', greatest(0, 5 - (r.tentativas + 1)));
    END IF;

    SELECT nome INTO v_nome FROM administradores WHERE lower(email) = lower(r.email);
    RETURN json_build_object('ok', v_nome IS NOT NULL, 'nome', v_nome, 'tipo', r.tipo, 'restantes', 5 - r.tentativas);
END $$;

CREATE OR REPLACE FUNCTION redefinir_senha(p_link TEXT, p_email TEXT, p_senha TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r reset_tokens%ROWTYPE; a administradores%ROWTYPE;
BEGIN
    IF length(coalesce(p_senha, '')) < 8 THEN RAISE EXCEPTION 'senha_curta'; END IF;
    SELECT * INTO r FROM reset_tokens WHERE token = p_link AND usado = FALSE AND expires_at > NOW();
    IF NOT FOUND OR lower(trim(p_email)) <> lower(trim(r.email)) THEN RETURN FALSE; END IF;

    SELECT * INTO a FROM administradores WHERE lower(email) = lower(r.email);
    IF NOT FOUND THEN RETURN FALSE; END IF;

    UPDATE administradores SET senha_hash = crypt(p_senha, gen_salt('bf', 10)), convite_pendente = FALSE
     WHERE id = a.id;
    UPDATE reset_tokens SET usado = TRUE WHERE lower(email) = lower(r.email) AND usado = FALSE;
    DELETE FROM sessoes WHERE admin_id = a.id;

    IF a.convite_pendente THEN
        INSERT INTO historico_atividades (usuario_nome, usuario_cargo, acao, descricao)
        VALUES (a.nome, coalesce(a.cargo::TEXT, ''), 'aceitou_convite',
                'Confirmou o e-mail ' || r.email || ' pelo convite e criou a própria senha');
    ELSE
        INSERT INTO historico_atividades (usuario_nome, usuario_cargo, acao, descricao)
        VALUES (a.nome, coalesce(a.cargo::TEXT, ''), 'redefiniu_senha',
                'Confirmou o e-mail ' || r.email || ' e redefiniu a própria senha pelo link recebido');
    END IF;
    RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION dados_link_redefinicao(p_link TEXT)
RETURNS JSON
LANGUAGE sql SECURITY DEFINER SET search_path = public, extensions AS $$
    SELECT json_build_object('email', r.email, 'expires_at', r.expires_at, 'nome', a.nome, 'tipo', r.tipo)
      FROM reset_tokens r LEFT JOIN administradores a ON lower(a.email) = lower(r.email)
     WHERE r.token = p_link AND r.usado = FALSE AND r.expires_at > NOW();
$$;

GRANT EXECUTE ON FUNCTION fazer_login(TEXT, TEXT), listar_usuarios(TEXT),
    salvar_usuario(TEXT, BIGINT, TEXT, TEXT, TEXT), alterar_ativo_usuario(TEXT, BIGINT, BOOLEAN),
    excluir_usuario(TEXT, BIGINT), criar_link_redefinicao(TEXT, TEXT), link_redefinicao_valido(TEXT),
    confirmar_email_redefinicao(TEXT, TEXT), redefinir_senha(TEXT, TEXT, TEXT), dados_link_redefinicao(TEXT)
TO anon, authenticated;
