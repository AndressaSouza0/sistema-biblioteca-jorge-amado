const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let editandoId = null;

function tokenSessao() {
    try { return JSON.parse(sessionStorage.getItem('admin') || '{}').token || ''; } catch { return ''; }
}

async function chamarFuncao(nome, params = {}) {
    const { data, error } = await supabaseClient.rpc(nome, { p_token: tokenSessao(), ...params });
    if (error) {
        if ((error.message || '').includes('sessao_invalida')) {
            alert('Sua sessão expirou. Faça login novamente.');
            sessionStorage.removeItem('admin');
            location.href = '/Fronted sistema/login/login.html';
        }
        throw error;
    }
    return data;
}

function escaparHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function paraOnclick(texto) {
    return escaparHtml(String(texto ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
}

function formatarUltimoAcesso(iso) {
    if (!iso) return 'Nunca acessou';
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function badgeCargo(cargo) {
    const c = (cargo || '').toLowerCase();
    const label = cargo || '—';
    return `<span class="badge-cargo badge-${escaparHtml(c)}">${escaparHtml(label)}</span>`;
}

function renderizarUsuarios(lista) {
    const grid  = document.getElementById('usuariosGrid');
    const vazio = document.getElementById('usuariosVazio');
    grid.innerHTML = '';

    const adminAtual = JSON.parse(sessionStorage.getItem('admin') || '{}');
    const outros = (lista || []).filter(u => u.id !== adminAtual.id);

    if (!outros.length) {
        mostrarVazio(lista && lista.length
            ? { titulo: 'Nenhum outro usuário cadastrado', texto: 'Por enquanto só existe a sua conta. Clique em <b>Novo usuário</b> para convidar bibliotecários e auxiliares.' }
            : { titulo: 'Nenhum usuário cadastrado', texto: 'Ainda não há nenhum usuário cadastrado. Clique em <b>Novo usuário</b> para convidar alguém.' });
    } else {
        vazio.style.display = 'none';
    }
    if (!lista || !lista.length) return;

    lista.forEach(u => {
        const card = document.createElement('div');
        card.className = `usuario-card${u.ativo ? '' : ' inativo'}`;

        const statusBadge = !u.ativo
            ? '<span class="badge-status badge-inativo"><i class="bi bi-x-circle-fill"></i> Inativo</span>'
            : u.convite_pendente
                ? '<span class="badge-status badge-pendente" title="Ainda não confirmou o e-mail nem criou a senha"><i class="bi bi-envelope-exclamation"></i> Convite pendente</span>'
                : '<span class="badge-status badge-ativo"><i class="bi bi-check-circle-fill"></i> Ativo</span>';

        const ehProprio = u.id === adminAtual.id;

        card.innerHTML = `
            <div class="usuario-card-topo">
                <div class="usuario-avatar"><i class="bi bi-person-circle"></i></div>
                <div class="usuario-info">
                    <div class="usuario-nome">${escaparHtml(u.nome)}</div>
                    <div class="usuario-email">${escaparHtml(u.email)}</div>
                </div>
                ${badgeCargo(u.cargo)}
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                ${statusBadge}
                <span class="usuario-meta"><i class="bi bi-clock"></i> ${formatarUltimoAcesso(u.ultimo_acesso)}</span>
            </div>
            <div class="usuario-acoes">
                <button class="btn-acao-user primary" onclick="enviarResetSenha('${paraOnclick(u.email)}', '${paraOnclick(u.nome)}', ${!!u.convite_pendente})">
                    ${u.convite_pendente ? '<i class="bi bi-send"></i> Reenviar convite' : '<i class="bi bi-key"></i> Redefinir senha'}
                </button>
                ${!ehProprio ? `
                <button class="btn-acao-user" onclick="toggleAtivo('${u.id}', ${u.ativo}, '${paraOnclick(u.nome)}', '${paraOnclick(u.email)}')">
                    <i class="bi bi-${u.ativo ? 'person-dash' : 'person-check'}"></i>
                    ${u.ativo ? 'Desativar' : 'Ativar'}
                </button>
                <button class="btn-acao-user danger" onclick="excluirUsuario('${u.id}', '${paraOnclick(u.nome)}', '${paraOnclick(u.email)}')">
                    <i class="bi bi-trash3"></i>
                </button>` : `<span class="usuario-meta" style="font-size:.72rem;font-style:italic;opacity:.7">sua conta</span>`}
            </div>
        `;
        grid.appendChild(card);
    });
}

function mostrarVazio({ titulo, texto, icone = 'bi-people', botao = true }) {
    document.getElementById('usuariosVazioIcone').className = `bi ${icone}`;
    document.getElementById('usuariosVazioTitulo').textContent = titulo;
    document.getElementById('usuariosVazioTexto').innerHTML = texto;
    document.getElementById('usuariosVazioBotao').style.display = botao ? '' : 'none';
    document.getElementById('usuariosVazio').style.display = 'flex';
}

async function carregarUsuarios() {
    try {
        const data = await chamarFuncao('listar_usuarios');
        renderizarUsuarios(data || []);
    } catch (err) {
        console.error('Erro ao carregar usuários:', err);
        document.getElementById('usuariosGrid').innerHTML = '';
        mostrarVazio({ titulo: 'Não foi possível carregar os usuários', icone: 'bi-wifi-off', botao: false,
            texto: 'Verifique a internet e <a href="#" onclick="carregarUsuarios(); return false">tente de novo</a>.' });
    }
}

let respostaAviso = null;

function mostrarAviso({ cor = 'azul', icone = 'bi-envelope', titulo, texto = '', nome = '', email = '',
                        link = '', confirmar = 'OK', cancelar = '', enviando = '' }) {
    if (respostaAviso) { const r = respostaAviso; respostaAviso = null; r(false); }

    const icon = document.getElementById('avisoIcone');
    icon.className = `modal-icone-sair ${cor}`;
    icon.innerHTML = `<i class="bi ${icone}"></i>`;
    document.getElementById('avisoTitulo').textContent = titulo;
    const p = document.getElementById('avisoTexto');
    p.textContent = texto;
    p.style.display = texto ? '' : 'none';

    document.getElementById('avisoPessoa').style.display = (nome || email) ? '' : 'none';
    document.getElementById('avisoNome').textContent  = nome || email;
    document.getElementById('avisoEmail').textContent = nome ? email : '';

    document.getElementById('avisoLink').style.display = link ? '' : 'none';
    document.getElementById('avisoLinkTexto').value = link;
    document.getElementById('avisoLinkCopiar').innerHTML = '<i class="bi bi-clipboard"></i> <span>Copiar</span>';

    document.getElementById('avisoEnviando').style.display = enviando ? '' : 'none';
    document.getElementById('avisoEnviandoTexto').textContent = enviando;
    document.getElementById('avisoAcoes').style.display = enviando ? 'none' : '';

    const cancelarBtn = document.getElementById('avisoCancelar');
    cancelarBtn.style.display = cancelar ? '' : 'none';
    cancelarBtn.textContent = cancelar;
    const confirmarBtn = document.getElementById('avisoConfirmar');
    confirmarBtn.className = `btn-modal-sair ${cor}`;
    confirmarBtn.textContent = confirmar;

    document.getElementById('modalAviso').classList.add('ativo');
    document.body.style.overflow = 'hidden';
    if (!enviando) setTimeout(() => confirmarBtn.focus(), 50);
    return new Promise(resolve => { respostaAviso = resolve; });
}

function responderAviso(valor) {
    document.getElementById('modalAviso').classList.remove('ativo');
    document.body.style.overflow = '';
    const r = respostaAviso;
    respostaAviso = null;
    if (r) r(valor);
}

function fecharAviso(event) {
    if (event.target !== document.getElementById('modalAviso')) return;
    if (document.getElementById('avisoEnviando').style.display !== 'none') return;
    responderAviso(false);
}

async function copiarLinkAviso() {
    const campo = document.getElementById('avisoLinkTexto');
    try { await navigator.clipboard.writeText(campo.value); }
    catch { campo.select(); document.execCommand('copy'); }
    document.getElementById('avisoLinkCopiar').innerHTML = '<i class="bi bi-check2"></i> <span>Copiado!</span>';
}

function avisoErro(titulo, texto) {
    return mostrarAviso({ cor: 'vermelho', icone: 'bi-x-circle', titulo, texto, confirmar: 'Fechar' });
}

function primeiroNome(nome) {
    return (nome || '').trim().split(/\s+/)[0] || 'A pessoa';
}

function abrirModalNovoUsuario() {
    editandoId = null;
    document.getElementById('modalUsuarioTitulo').textContent = 'Novo Usuário';
    document.getElementById('btnSalvarUsuarioTexto').textContent = 'Enviar convite';
    document.getElementById('u-nome').value  = '';
    document.getElementById('u-email').value = '';
    document.getElementById('u-cargo').value = '';
    document.getElementById('u-email').readOnly = false;
    limparAlertaModal();
    document.getElementById('modalUsuario').classList.add('ativo');
    document.body.style.overflow = 'hidden';
    if (typeof window.initCustomSelects === 'function') window.initCustomSelects();
}

function fecharModalUsuario() {
    document.getElementById('modalUsuario').classList.remove('ativo');
    document.body.style.overflow = '';
    editandoId = null;
}

function fecharModalUsuarioOverlay(event) {
    if (event.target === document.getElementById('modalUsuario')) fecharModalUsuario();
}

function exibirAlertaModal(msg, tipo) {
    const el = document.getElementById('alertaModal');
    el.innerHTML = `<i class="bi bi-${tipo === 'sucesso' ? 'check-circle' : 'exclamation-circle'}"></i> ${msg}`;
    el.className = `alerta-modal ${tipo}`;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = 'alerta-modal'; el.textContent = ''; }, 5000);
}

function limparAlertaModal() {
    const el = document.getElementById('alertaModal');
    el.className = 'alerta-modal'; el.textContent = '';
}

async function salvarUsuario() {
    const nome  = document.getElementById('u-nome').value.trim();
    const email = document.getElementById('u-email').value.trim();
    const cargo = document.getElementById('u-cargo').value;
    const btn   = document.getElementById('btnSalvarUsuario');

    if (nome.length < 3) { exibirAlertaModal('Informe o nome completo.', 'erro'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { exibirAlertaModal('Informe um e-mail válido.', 'erro'); return; }
    if (!cargo)           { exibirAlertaModal('Selecione o cargo.', 'erro'); return; }

    btn.disabled = true;

    try {
        const resultado = await chamarFuncao('salvar_usuario', {
            p_id: editandoId, p_nome: nome, p_email: email, p_cargo: cargo
        });
        if (resultado?.resultado === 'email_duplicado') {
            exibirAlertaModal('Este e-mail já está cadastrado.', 'erro');
            return;
        }

        fecharModalUsuario();
        carregarUsuarios();
        if (resultado?.link) {
            mostrarAviso({ icone: 'bi-send', titulo: 'Enviando convite…', nome, email,
                           enviando: 'Enviando o convite por e-mail…' });
            await enviarLinkPorEmail(resultado.link, email, nome, 'convite');
        }

    } catch (err) {
        console.error('Erro ao salvar usuário:', err);
        exibirAlertaModal('Erro ao salvar. Tente novamente.', 'erro');
    } finally {
        btn.disabled = false;
    }
}

async function toggleAtivo(id, ativoAtual, nome, email) {
    const ok = await mostrarAviso(ativoAtual
        ? { cor: 'amarelo', icone: 'bi-person-dash', titulo: 'Desativar usuário?', nome, email,
            texto: 'A pessoa não consegue mais entrar no sistema até ser ativada de novo. Nada é apagado.',
            confirmar: 'Desativar', cancelar: 'Cancelar' }
        : { cor: 'verde', icone: 'bi-person-check', titulo: 'Ativar usuário?', nome, email,
            texto: 'A pessoa volta a conseguir entrar no sistema com a senha dela.',
            confirmar: 'Ativar', cancelar: 'Cancelar' });
    if (!ok) return;

    try {
        await chamarFuncao('alterar_ativo_usuario', { p_id: Number(id), p_ativo: !ativoAtual });
        carregarUsuarios();
    } catch (err) {
        console.error('Erro ao alterar status:', err);
        avisoErro('Não foi possível alterar', 'Erro ao alterar o status do usuário. Tente novamente.');
    }
}

let usuarioParaExcluir = null;

function excluirUsuario(id, nome, email) {
    usuarioParaExcluir = id;
    document.getElementById('excluirNome').textContent  = nome;
    document.getElementById('excluirEmail').textContent = email || '';
    document.getElementById('modalExcluirUsuario').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}

function fecharModalExcluir(event) {
    const modal = document.getElementById('modalExcluirUsuario');
    if (event && event.target !== modal) return;
    modal.classList.remove('ativo');
    document.body.style.overflow = '';
    usuarioParaExcluir = null;
}

async function confirmarExclusaoUsuario() {
    if (!usuarioParaExcluir) return;
    const btn = document.getElementById('btnConfirmarExcluir');
    btn.disabled = true;
    try {
        await chamarFuncao('excluir_usuario', { p_id: Number(usuarioParaExcluir) });
        fecharModalExcluir();
        carregarUsuarios();
    } catch (err) {
        console.error('Erro ao excluir:', err);
        fecharModalExcluir();
        avisoErro('Não foi possível excluir', 'Erro ao excluir o usuário. Tente novamente.');
    } finally {
        btn.disabled = false;
    }
}

async function enviarResetSenha(email, nome, convitePendente) {
    const convite = !!convitePendente;
    const ok = await mostrarAviso(convite
        ? { icone: 'bi-send', titulo: 'Reenviar convite?', nome, email,
            texto: 'Um novo convite será enviado para este e-mail. O novo link vale 7 dias.',
            confirmar: 'Reenviar convite', cancelar: 'Cancelar' }
        : { icone: 'bi-key', titulo: 'Redefinir senha?', nome, email,
            texto: 'Um link para criar uma nova senha será enviado para este e-mail. Ele vale 24 horas.',
            confirmar: 'Enviar link', cancelar: 'Cancelar' });
    if (!ok) return;

    mostrarAviso({ icone: convite ? 'bi-send' : 'bi-key', titulo: convite ? 'Enviando convite…' : 'Enviando link…',
                   nome, email, enviando: 'Enviando e-mail…' });
    try {

        const token = await chamarFuncao('criar_link_redefinicao', { p_email: email });
        await enviarLinkPorEmail(token, email, nome, convite ? 'convite' : 'redefinicao');
    } catch (err) {
        console.error('Erro ao gerar link:', err);
        avisoErro('Não foi possível gerar o link', 'Erro ao gerar o link. Tente novamente.');
    }
}

async function enviarLinkPorEmail(token, email, nome, tipo) {
    const convite  = tipo === 'convite';
    const validade = convite ? '7 dias' : '24 horas';
    const servidor = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
        ? 'http://127.0.0.1:3000' : '';
    let enviado = false;
    try {
        const resp = await fetch(`${servidor}/api/email/redefinir-senha`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token })
        });
        enviado = (await resp.json()).sucesso === true;
    } catch { enviado = false; }

    if (typeof registrarHistorico === 'function')
        registrarHistorico(supabaseClient, convite ? 'enviou_convite' : 'liberou_redefinicao_senha',
            (convite ? `Enviou convite de acesso para ${nome || email} (${email})`
                     : `Liberou a redefinição de senha de ${nome || email} (${email})`) +
            (enviado ? ' — link enviado por e-mail' : ' — link copiado manualmente'));

    if (enviado) {
        mostrarAviso({ cor: 'verde', icone: 'bi-envelope-check', nome, email, confirmar: 'Entendi',
            titulo: convite ? 'Convite enviado!' : 'Link enviado!',
            texto: convite
                ? `${primeiroNome(nome)} vai receber um e-mail para confirmar o endereço e criar a própria senha. O link vale ${validade}; até lá a conta aparece como "Convite pendente".`
                : `${primeiroNome(nome)} vai receber um e-mail para confirmar o endereço e criar a nova senha. O link vale ${validade} e a redefinição aparece no Histórico.` });
        return;
    }

    const url = `${location.origin}/Fronted%20sistema/login/confirmar-email.html?token=${token}`;
    mostrarAviso({ cor: 'amarelo', icone: 'bi-exclamation-triangle', nome, email, link: url, confirmar: 'Fechar',
        titulo: 'E-mail não enviado',
        texto: `Copie o link abaixo e envie para ${primeiroNome(nome)} pelo WhatsApp ou outro meio. Ele vale ${validade}.` });
}

function exibirData() {
    const el = document.getElementById('dataAtual');
    if (!el) return;
    el.textContent = new Date().toLocaleDateString('pt-BR', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    });
}

function abrirModalSair() {
    const admin = JSON.parse(sessionStorage.getItem('admin') || '{}');
    document.getElementById('modalNome').textContent  = admin.nome  || '—';
    document.getElementById('modalCargo').textContent = admin.cargo || '—';
    document.getElementById('modalSair').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}
function fecharModalSair(event) {
    if (event && event.target !== document.getElementById('modalSair')) return;
    document.getElementById('modalSair').classList.remove('ativo');
    document.body.style.overflow = '';
}
function confirmarSaida() {
    sessionStorage.removeItem('admin');
    window.location.href = '/Fronted sistema/login/login.html';
}

function carregarUsuario() {
    const admin = JSON.parse(sessionStorage.getItem('admin') || '{}');
    if (!admin.id) {
        window.location.href = '/Fronted sistema/login/login.html';
        return;
    }
    const nomeEl  = document.getElementById('sidebarNome');
    const cargoEl = document.getElementById('sidebarCargo');
    if (nomeEl)  nomeEl.textContent  = admin.nome  || '—';
    if (cargoEl) cargoEl.textContent = admin.cargo || '';
}

function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('collapsed');
}

function toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    sidebar.classList.toggle('mobile-open');
    overlay.classList.toggle('active');
    document.body.style.overflow = sidebar.classList.contains('mobile-open') ? 'hidden' : '';
}

function closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('active');
    document.body.style.overflow = '';
}

document.addEventListener('DOMContentLoaded', () => {
    if (typeof exigirPermissao === 'function') exigirPermissao('cadastrar_usuarios');
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
    exibirData();
    carregarUsuario();
    carregarUsuarios();
});
