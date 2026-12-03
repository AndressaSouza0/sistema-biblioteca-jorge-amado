const listaAjuda    = document.getElementById('listaAjuda');
const searchInput   = document.getElementById('searchInput');
const noDataMessage = document.getElementById('noDataMessage');
let categoriaAtual  = 'todos';

function normalizarTexto(str) {
    return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function aplicarFiltros() {
    const termo = normalizarTexto(searchInput.value.trim());
    let visiveis = 0;

    listaAjuda.querySelectorAll('.ajuda-card').forEach(card => {
        const daAba = true;
        let itensVisiveis = 0;

        card.querySelectorAll('.ajuda-item').forEach(item => {
            const bate = !termo || normalizarTexto(item.textContent).includes(termo);
            item.style.display = bate ? '' : 'none';
            if (bate) {
                itensVisiveis++;

                if (termo) item.open = true;
            }
        });

        const mostra = daAba && itensVisiveis > 0;
        card.style.display = mostra ? '' : 'none';
        if (mostra) visiveis++;
    });

    document.getElementById('ajudaAtalhos')?.classList.toggle('escondido', !!termo);

    noDataMessage.style.display = visiveis === 0 ? 'block' : 'none';
    noDataMessage.textContent = termo
        ? `Nenhum assunto encontrado para "${searchInput.value.trim()}"`
        : 'Nenhum assunto encontrado';
}

searchInput.addEventListener('input', aplicarFiltros);

function abrirAssunto(id) {
    const item = document.getElementById(id);
    if (!item) return;
    item.open = true;
    item.scrollIntoView({ behavior: 'smooth', block: 'center' });
    item.classList.remove('destacar');
    void item.offsetWidth;
    item.classList.add('destacar');
}

function montarAtalhosDeTela() {
    document.querySelectorAll('.tela-card').forEach(botao => {
        const card = listaAjuda.querySelector(`.ajuda-card[data-cat="${botao.dataset.alvo}"]`);
        if (!card) { botao.remove(); return; }
        const n = card.querySelectorAll('.ajuda-item').length;
        botao.querySelector('small').textContent = n === 1 ? '1 dúvida' : `${n} dúvidas`;
        botao.addEventListener('click', () => irParaAba(botao.dataset.alvo));
    });
    const tarefas = document.querySelector('.tarefas-grid');
    if (tarefas && !tarefas.children.length) {
        tarefas.previousElementSibling?.remove();
        tarefas.remove();
    }
}

function irParaAba(cat) {
    fecharAtalhos();
    const card = listaAjuda.querySelector(`.ajuda-card[data-cat="${cat}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function abrirAtalhos() {
    document.getElementById('modalAtalhos').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}
function fecharAtalhos(event) {
    if (event && event.target !== document.getElementById('modalAtalhos')) return;
    document.getElementById('modalAtalhos').classList.remove('ativo');
    document.body.style.overflow = '';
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

function carregarUsuario() {
    document.querySelectorAll('nav a').forEach(link => {
        const texto = link.querySelector('.nav-text');
        if (texto) link.setAttribute('data-tip', texto.textContent.trim());
    });
    const admin = JSON.parse(sessionStorage.getItem('admin') || 'null');
    if (!admin) return;
    const primeiroNome = admin.nome ? admin.nome.split(' ')[0] : '—';
    const elNome   = document.getElementById('sidebarNome');
    const elCargo  = document.getElementById('sidebarCargo');
    const elMNome  = document.getElementById('modalNome');
    const elMCargo = document.getElementById('modalCargo');
    if (elNome)   elNome.textContent   = primeiroNome;
    if (elCargo)  elCargo.textContent  = admin.cargo || '';
    if (elMNome)  elMNome.textContent  = admin.nome  || '—';
    if (elMCargo) elMCargo.textContent = admin.cargo || '—';
}

function abrirModalSair() {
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

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    fecharAtalhos();
    fecharModalSair();
});

function filtrarGuiaPorCargo() {
    if (typeof temPermissao !== 'function') return;
    document.querySelectorAll('[data-permissao]').forEach(el => {
        const precisa = el.dataset.permissao.split(',').map(p => p.trim());
        if (!precisa.some(p => temPermissao(p))) el.remove();
    });

    listaAjuda.querySelectorAll('.ajuda-card').forEach(card => {
        if (!card.querySelector('.ajuda-item')) card.remove();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    carregarUsuario();
    filtrarGuiaPorCargo();
    montarAtalhosDeTela();
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
});
