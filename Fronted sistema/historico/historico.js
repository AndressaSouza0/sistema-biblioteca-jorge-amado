const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let todasAtividades = [];

function badgeAcao(acao) {
    if (!acao) return '';
    const a = acao.toLowerCase();
    if (a.includes('livro'))       return `<span class="badge-acao badge-livro"><i class="bi bi-book"></i> Livro</span>`;
    if (a.includes('aluno'))       return `<span class="badge-acao badge-aluno"><i class="bi bi-person"></i> Aluno</span>`;
    if (a.includes('emprestimo') || a.includes('empréstimo'))
                                   return `<span class="badge-acao badge-emprestimo"><i class="bi bi-arrow-right-circle"></i> Empréstimo</span>`;
    if (a.includes('devoluc') || a.includes('devolução'))
                                   return `<span class="badge-acao badge-devolucao"><i class="bi bi-arrow-left-circle"></i> Devolução</span>`;
    if (a.includes('doac') || a.includes('doação'))
                                   return `<span class="badge-acao badge-doacao"><i class="bi bi-heart"></i> Doação</span>`;
    if (a.includes('renovac'))     return `<span class="badge-acao badge-renovacao"><i class="bi bi-arrow-repeat"></i> Renovação</span>`;
    if (a.includes('senha'))       return `<span class="badge-acao badge-senha"><i class="bi bi-key"></i> Senha</span>`;
    if (a.includes('convite'))     return `<span class="badge-acao badge-senha"><i class="bi bi-envelope-check"></i> Convite</span>`;
    return `<span class="badge-acao badge-livro">${escaparHtml(acao)}</span>`;
}

function escaparHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatarDataHora(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function renderizarHistorico(lista) {
    const tbody = document.getElementById('historicoBody');
    const vazio = document.getElementById('historicoVazio');
    const contador = document.getElementById('historicoContador');

    tbody.innerHTML = '';

    if (!lista || lista.length === 0) {
        vazio.style.display = 'block';
        contador.textContent = '';
        return;
    }

    vazio.style.display = 'none';
    contador.textContent = `${lista.length} registro${lista.length !== 1 ? 's' : ''} encontrado${lista.length !== 1 ? 's' : ''}`;

    lista.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="white-space:nowrap">${formatarDataHora(item.created_at)}</td>
            <td>${escaparHtml(item.usuario_nome) || '—'}</td>
            <td style="white-space:nowrap">${escaparHtml(item.usuario_cargo) || '—'}</td>
            <td>${badgeAcao(item.acao)}</td>
            <td>${escaparHtml(item.descricao) || '—'}</td>
        `;
        tbody.appendChild(tr);
    });
}

function aplicarFiltros() {
    const filtroAcao = document.getElementById('filtroAcao').value.toLowerCase();
    const valorInicio = document.getElementById('filtroDataInicio').value;
    const valorFim    = document.getElementById('filtroDataFim').value;

    let lista = [...todasAtividades];

    if (filtroAcao) {
        lista = lista.filter(i => (i.acao || '').toLowerCase().includes(filtroAcao));
    }

    if (valorInicio) {

        const inicio = new Date(`${valorInicio}T00:00:00`);
        lista = lista.filter(i => new Date(i.created_at) >= inicio);
    }

    if (valorFim) {
        const fim = new Date(`${valorFim}T23:59:59.999`);
        lista = lista.filter(i => new Date(i.created_at) <= fim);
    }

    renderizarHistorico(lista);
}

function limparFiltros() {
    document.getElementById('filtroAcao').value = '';
    document.getElementById('filtroDataInicio').value = '';
    document.getElementById('filtroDataFim').value = '';
    renderizarHistorico(todasAtividades);
}

async function carregarHistoricoAtividades() {
    try {
        const { data, error } = await supabaseClient
            .from('historico_atividades')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(500);

        if (error) throw error;

        todasAtividades = data || [];
        renderizarHistorico(todasAtividades);

    } catch (err) {
        console.error('Erro ao carregar histórico:', err);
        document.getElementById('historicoVazio').style.display = 'block';
        document.getElementById('historicoVazio').innerHTML =
            `<i class="bi bi-exclamation-circle"></i> Erro ao carregar histórico: ${escaparHtml(err.message || err)}`;
    }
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
    if (typeof exigirPermissao === 'function') exigirPermissao('historico');
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
    exibirData();
    carregarUsuario();
    carregarHistoricoAtividades();

});
