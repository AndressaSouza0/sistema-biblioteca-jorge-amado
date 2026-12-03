const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const areaListagem  = document.getElementById('area-listagem');
const areaCadastro  = document.getElementById('area-cadastro');
const bookTableBody = document.getElementById('bookTableBody');
const noDataMessage = document.getElementById('noDataMessage');
const formDoacao    = document.getElementById('formDoacao');
const selectGenero  = document.getElementById('genero');
const inputQtd      = document.getElementById('quantidade');
const inputIsbn     = document.getElementById('isbn');

let isbnParaExcluir = null;
let filtroAtual     = null;

function showToast(msg, tipo = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    toast.innerHTML = `<span class="toast-icon">${tipo === 'success' ? '✅' : '❌'}</span><span>${msg}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = 'all 0.4s';
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

document.getElementById('openModal').onclick = () => {
    areaListagem.style.display = 'none';
    areaCadastro.style.display = 'block';
};

function fecharCadastro() {
    areaCadastro.style.display = 'none';
    areaListagem.style.display = 'block';
    formDoacao.reset();
    document.getElementById('containerEtiquetas').innerHTML = '';
    document.getElementById('labelEtiquetas').style.display = 'none';
    document.getElementById('helperEtiquetas').style.display = 'none';
}

async function carregarGenerosNoSelect() {
    const { data, error } = await supabaseClient.from('generos').select('*').order('nome');
    if (error || !data) return;

    selectGenero.innerHTML = '<option value="">Selecione um gênero</option>';
    data.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g.nome;
        opt.textContent = g.nome;
        selectGenero.appendChild(opt);
    });
}

async function atualizarBarraDeGeneros() {
    const { data: generos } = await supabaseClient.from('generos').select('*').order('nome');
    const { data: doacoes } = await supabaseClient.from('doacoes').select('genero');

    if (filtroAtual && !generos?.some(g => g.nome === filtroAtual)) {
        filtroAtual = null;
        listarDoacoes();
    }

    montarFiltroGeneros(document.getElementById('genresTabs'), {
        total: doacoes?.length || 0,
        generos: (generos || []).map(g => ({
            nome: g.nome,
            qtd: doacoes?.filter(d => d.genero === g.nome).length || 0
        })),
        selecionado: filtroAtual,
        aoSelecionar: nome => {
            filtroAtual = nome;
            listarDoacoes(nome);
        }
    });
}

async function listarDoacoes(filtroGenero = null) {
    let query = supabaseClient.from('doacoes').select('*').order('created_at', { ascending: false });
    if (filtroGenero) query = query.eq('genero', filtroGenero);

    const { data: doacoes, error } = await query;
    if (error) { console.error(error); return; }

    bookTableBody.innerHTML = '';

    if (!doacoes || doacoes.length === 0) {
        noDataMessage.style.display = 'block';
        return;
    }

    noDataMessage.style.display = 'none';

    const isbns = [...new Set(doacoes.map(d => d.isbn))];
    const { data: exemplares } = await supabaseClient
        .from('exemplares')
        .select('isbn_vinculado, status, codigo_rfid, codigo_interno')
        .in('isbn_vinculado', isbns);

    doacoes.forEach(doacao => {
        const exDoacao    = exemplares?.filter(e => e.isbn_vinculado === doacao.isbn) || [];
        const total       = exDoacao.length;
        const disponiveis = exDoacao.filter(e => e.status === 'Disponível').length;
        const dataFormatada = new Date(doacao.created_at).toLocaleDateString('pt-BR');

        const tr = document.createElement('tr');
        if (total > 0 && disponiveis === 0) tr.classList.add('livro-emprestado');
        tr.innerHTML = `
            <td>${doacao.nome_doador}</td>
            <td>${doacao.titulo}</td>
            <td>${doacao.autor}</td>
            <td><span class="badge-genero">${doacao.genero || 'N/A'}</span></td>
            <td><span class="status-count">${disponiveis}/${total}</span></td>
            <td>
                <button class="btn-tags" onclick='abrirModalEtiquetas(${JSON.stringify({ titulo: doacao.titulo, exemplares: exDoacao }).replace(/'/g, '&#39;')})'>
                    <i class="bi bi-tag"></i> ${total}
                </button>
            </td>
            <td>
                <button class="btn-delete" onclick="confirmarExclusao('${doacao.isbn}', '${(doacao.titulo || '').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" title="Excluir">
                    <i class="bi bi-trash3"></i>
                </button>
            </td>
        `;
        bookTableBody.appendChild(tr);
    });
}

function normalizarTexto(str) {
    return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

document.getElementById('searchInput').addEventListener('input', function () {
    const termo = normalizarTexto(this.value);
    const linhas = document.querySelectorAll('#bookTableBody tr');
    let visiveis = 0;
    linhas.forEach(tr => {
        const texto = normalizarTexto(tr.textContent);
        const mostra = !termo || texto.includes(termo);
        tr.style.display = mostra ? '' : 'none';
        if (mostra) visiveis++;
    });
    noDataMessage.style.display = (visiveis === 0) ? 'block' : 'none';
    noDataMessage.textContent = termo ? `Nenhuma doação encontrada para "${this.value}"` : 'Nenhuma doação registrada.';
});

formDoacao.onsubmit = async (e) => {
    e.preventDefault();

    const isbnLimpo = inputIsbn.value.replace(/\D/g, '');
    const inputsRfid = Array.from(document.querySelectorAll('.input-rfid'));
    const inputsCodigo = Array.from(document.querySelectorAll('.input-codigo-interno'));

    const dadosDoacao = {
        nome_doador: document.getElementById('nome_doador').value.trim(),
        isbn:        isbnLimpo,
        titulo:      document.getElementById('titulo').value.trim(),
        autor:       document.getElementById('autor').value.trim(),
        edicao:      document.getElementById('edicao').value.trim(),
        ano:         parseInt(document.getElementById('ano').value),
        genero:      selectGenero.value,
        quantidade:  parseInt(inputQtd.value)
    };

    const exemplares = inputsCodigo.map((inputCod, i) => ({
        isbn_vinculado: isbnLimpo,
        status:         'Disponível',
        codigo_rfid:    inputsRfid[i]?.value.trim() || null,
        codigo_interno: inputCod.value.trim()
    }));

    let doacaoGravada = null, livroCriado = false;
    try {

        const problema = await verificarEtiquetasLivres(supabaseClient, exemplares);
        if (problema) { showToast(problema, 'error'); return; }

        const { data: livroExistente } = await supabaseClient
            .from('livros').select('isbn').eq('isbn', isbnLimpo).maybeSingle();

        const { data: novaDoacao, error: errD } = await supabaseClient
            .from('doacoes').insert([dadosDoacao]).select().single();
        if (errD) throw errD;
        doacaoGravada = novaDoacao;

        const { error: errL } = await supabaseClient.from('livros').upsert([{
            isbn:   isbnLimpo,
            titulo: dadosDoacao.titulo,
            autor:  dadosDoacao.autor,
            edicao: dadosDoacao.edicao,
            ano:    dadosDoacao.ano,
            genero: dadosDoacao.genero
        }], { onConflict: 'isbn' });
        if (errL) throw errL;
        livroCriado = !livroExistente;

        if (exemplares.length > 0) {
            const { error: errE } = await supabaseClient.from('exemplares').insert(exemplares);
            if (errE) throw errE;
        }

        showToast('Doação registrada com sucesso!');
        if (typeof registrarHistorico === 'function')
            registrarHistorico(supabaseClient, 'registrou_doacao',
                `Registrou doação de "${dadosDoacao.nome_doador}": "${dadosDoacao.titulo}"`);
        fecharCadastro();
        listarDoacoes(filtroAtual);
        atualizarBarraDeGeneros();

    } catch (err) {
        if (livroCriado) await supabaseClient.from('livros').delete().eq('isbn', isbnLimpo);
        if (doacaoGravada) {
            const chave = doacaoGravada.id !== undefined ? ['id', doacaoGravada.id] : ['isbn', isbnLimpo];
            await supabaseClient.from('doacoes').delete().eq(chave[0], chave[1]);
        }
        showToast('Erro ao registrar: ' + err.message, 'error');
    }
};

function abrirModalEtiquetas(livro) {
    document.getElementById('modalEtiquetasTitulo').textContent = livro.titulo;
    document.getElementById('modalTotalEtiquetas').textContent  = `Total: ${livro.exemplares.length}`;

    const grid = document.getElementById('modalEtiquetasGrid');
    grid.innerHTML = livro.exemplares.map((ex, i) => {
        const rfid = ex.codigo_rfid || '—';
        const codInterno = ex.codigo_interno || '—';
        return `
            <div class="tag-card${ex.status === 'Emprestado' ? ' tag-emprestado' : ''}">
                <div class="tag-header">
                    <i class="bi bi-upc-scan" style="color:#3b82f6;"></i>
                    <span class="tag-code">${codInterno}</span>
                </div>
                <div class="tag-body">
                    <p>Exemplar #${i + 1}</p>
                    <p class="tag-rfid-info"><i class="bi bi-broadcast"></i> RFID: ${rfid}</p>
                    <span class="${ex.status === 'Emprestado' ? 'badge-emprestado' : 'badge-disponivel'}">${ex.status || 'Disponível'}</span>
                </div>
            </div>
        `;
    }).join('');

    document.getElementById('modalEtiquetas').style.display = 'flex';
}

function confirmarExclusao(isbn, titulo) {
    isbnParaExcluir = isbn;
    document.getElementById('nomeLivroExcluir').textContent = titulo;
    document.getElementById('deleteModal').style.display    = 'flex';
}

function fecharModalDelete() {
    document.getElementById('deleteModal').style.display = 'none';
    isbnParaExcluir = null;
}

document.getElementById('confirmDeleteBtn').onclick = async () => {
    if (!isbnParaExcluir) return;

    try {

        const bloqueio = await verificarExclusaoLivro(supabaseClient, isbnParaExcluir);
        if (bloqueio) {
            showToast(bloqueio, 'error');
            fecharModalDelete();
            return;
        }

        const { error: errD } = await supabaseClient.from('doacoes').delete().eq('isbn', isbnParaExcluir);
        if (errD) throw errD;

        const { error: errE } = await supabaseClient.from('exemplares').delete().eq('isbn_vinculado', isbnParaExcluir);
        if (errE) throw errE;

        const { error: errL } = await supabaseClient.from('livros').delete().eq('isbn', isbnParaExcluir);
        if (errL) throw errL;

        showToast('Doação excluída com sucesso!');
        fecharModalDelete();
        listarDoacoes(filtroAtual);
        atualizarBarraDeGeneros();

    } catch (err) {
        showToast('Erro ao excluir: ' + err.message, 'error');
        fecharModalDelete();
    }
};

async function gerarProximoCodigo() {
    const { data } = await supabaseClient
        .from('exemplares')
        .select('codigo_interno')
        .not('codigo_interno', 'is', null)
        .like('codigo_interno', 'LIV-%')
        .order('codigo_interno', { ascending: false })
        .limit(1);

    let proximo = 1;
    if (data && data.length > 0) {
        const num = parseInt(data[0].codigo_interno.replace('LIV-', ''));
        if (!isNaN(num)) proximo = num + 1;
    }
    return proximo;
}

async function preencherCodigosAuto() {
    const inputs = document.querySelectorAll('#containerEtiquetas .input-codigo-interno');
    if (!inputs.length) return;

    let proximo = await gerarProximoCodigo();
    inputs.forEach(input => {
        input.value = `LIV-${String(proximo).padStart(4, '0')}`;
        proximo++;
    });
}

inputQtd.addEventListener('input', function () {
    const qtd = parseInt(this.value);
    const container = document.getElementById('containerEtiquetas');
    const labelEt   = document.getElementById('labelEtiquetas');
    const helperEt  = document.getElementById('helperEtiquetas');

    container.innerHTML = '';

    if (qtd > 0 && qtd <= 50) {
        labelEt.style.display  = 'block';
        helperEt.style.display = 'block';

        const btnAutoContainer = document.createElement('div');
        btnAutoContainer.style.cssText = 'width:100%; margin-bottom:10px; display:flex; gap:8px; align-items:center;';
        btnAutoContainer.innerHTML = `
            <button type="button" class="btn-gerar-codigo" onclick="preencherCodigosAuto()">
                <i class="bi bi-lightning-charge"></i> Gerar códigos internos
            </button>
            <span style="font-size:0.82rem; color:#888;">Os códigos LIV-XXXX são gerados automaticamente</span>
        `;
        container.appendChild(btnAutoContainer);

        for (let i = 1; i <= qtd; i++) {
            const grupo = document.createElement('div');
            grupo.className = 'etiqueta-dupla';
            grupo.innerHTML = `
                <span class="etiqueta-num">Exemplar ${i}</span>
                <div class="etiqueta-campos">
                    <div class="etiqueta-campo">
                        <label><i class="bi bi-broadcast"></i> Tag RFID</label>
                        <input
                            type="text"
                            class="input-rfid"
                            placeholder="Aproxime a tag ou digite"
                            maxlength="20"
                            oninput="this.value = this.value.replace(/\\D/g, '')"
                            onkeydown="if(event.key==='Enter')event.preventDefault()">
                    </div>
                    <div class="etiqueta-campo">
                        <label><i class="bi bi-upc-scan"></i> Código Interno</label>
                        <input
                            type="text"
                            class="input-codigo-interno"
                            placeholder="LIV-0001"
                            maxlength="10"
                            required
                            readonly>
                    </div>
                </div>
            `;
            container.appendChild(grupo);
        }

        preencherCodigosAuto();
    } else {
        labelEt.style.display  = 'none';
        helperEt.style.display = 'none';
    }
});

inputIsbn.addEventListener('input', (e) => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 13);
    let f = '';
    if (v.length > 0)  f += v.substring(0, 3);
    if (v.length > 3)  f += '-' + v.substring(3, 5);
    if (v.length > 5)  f += '-' + v.substring(5, 8);
    if (v.length > 8)  f += '-' + v.substring(8, 12);
    if (v.length > 12) f += '-' + v.substring(12, 13);
    e.target.value = f;
});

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

carregarGenerosNoSelect();
listarDoacoes();
atualizarBarraDeGeneros();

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
    if (elCargo)  elCargo.textContent  = admin.cargo  || '';
    if (elMNome)  elMNome.textContent  = admin.nome   || '—';
    if (elMCargo) elMCargo.textContent = admin.cargo  || '—';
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
document.addEventListener('DOMContentLoaded', carregarUsuario);
document.addEventListener('DOMContentLoaded', () => {
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
});
