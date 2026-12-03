const CARGOS_PERMISSOES = {

    'administrador': [
        'dashboard', 'livros', 'alunos', 'doacoes',
        'relatorio', 'cadastrar_usuarios', 'historico'
    ],

    'bibliotecario': [
        'dashboard', 'livros', 'alunos', 'emprestimo', 'doacoes',
        'whatsapp', 'relatorio', 'editar_acervo', 'gerenciar_alunos',
        'aprovar_renovacao'
    ],

    'auxiliar': [
        'livros', 'alunos', 'emprestimo', 'doacoes'
    ]
};

function normalizarCargo(cargo) {
    return (cargo || '')
        .toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[()]/g, '')
        .trim();
}

function getCargoAtual() {
    try {
        const admin = JSON.parse(sessionStorage.getItem('admin') || '{}');
        return normalizarCargo(admin.cargo);
    } catch { return ''; }
}

function temPermissao(permissao) {
    const cargo = getCargoAtual();
    return (CARGOS_PERMISSOES[cargo] || []).includes(permissao);
}

function aplicarPermissoes() {
    document.querySelectorAll('[data-permissao]').forEach(el => {
        const necessarias = el.dataset.permissao.split(',').map(p => p.trim());
        const temAcesso = necessarias.some(p => temPermissao(p));
        if (!temAcesso) el.style.display = 'none';
    });
}

function exigirPermissao(permissao, redirecionarPara) {
    if (!temPermissao(permissao)) {
        const LOGIN = '/Fronted sistema/login/login.html';
        const cargo = getCargoAtual();
        let destino = redirecionarPara;
        if (!destino) {
            if (!CARGOS_PERMISSOES[cargo]) destino = LOGIN;
            else destino = cargo === 'administrador'
                ? '/Fronted sistema/dashboard/dashboard.html'
                : '/Fronted sistema/Empréstimo/emprestimo.html';
        }
        if (decodeURI(location.pathname) === destino) destino = LOGIN;
        window.location.replace(destino);
    }
}

async function registrarHistorico(supabaseClient, acao, descricao) {
    try {
        const admin = JSON.parse(sessionStorage.getItem('admin') || '{}');
        if (!admin.nome) return;
        const { error } = await supabaseClient.from('historico_atividades').insert([{
            usuario_nome:  admin.nome,
            usuario_cargo: admin.cargo || '',
            acao,
            descricao
        }]);

        if (error) console.error('Erro ao registrar no histórico:', error.message);
    } catch (err) { console.error('Erro ao registrar no histórico:', err); }
}

window.normalizarCargo   = normalizarCargo;
window.temPermissao      = temPermissao;
window.getCargoAtual     = getCargoAtual;
window.aplicarPermissoes = aplicarPermissoes;
window.exigirPermissao   = exigirPermissao;
window.registrarHistorico = registrarHistorico;

(function () {
    function inserirLinkAjuda() {
        const nav = document.querySelector('.sidebar nav');
        if (!nav) return;

        const naTelaAjuda = location.pathname.toLowerCase().endsWith('/ajuda.html');

        const jaExiste = [...nav.querySelectorAll('a')]
            .some(a => a.pathname.toLowerCase().endsWith('/ajuda.html'));

        if (jaExiste || (naTelaAjuda && nav.querySelector('a.active'))) return;

        const a = document.createElement('a');
        a.href = '/Fronted sistema/ajuda/ajuda.html';
        a.setAttribute('data-tip', 'Como usar');
        if (naTelaAjuda) a.classList.add('active');
        a.innerHTML = '<i class="bi bi-question-circle"></i> <span class="nav-text">Como usar</span>';
        nav.appendChild(a);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', inserirLinkAjuda);
    } else {
        inserirLinkAjuda();
    }
})();
