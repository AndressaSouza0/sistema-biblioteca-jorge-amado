const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const areaListagem = document.getElementById("area-listagem");
const areaCadastro = document.getElementById("area-cadastro");
const btnAbrirCadastro = document.getElementById("openModal");
const btnCancelar = document.getElementById("btnCancelar");
const formLivro = document.getElementById("formCadastroLivroCorpo");
const selectGenero = document.getElementById('genero');
const bookTableBody = document.getElementById("bookTableBody");
const noDataMessage = document.getElementById("noDataMessage");
const modalGenero = document.getElementById("modalGenero");
const btnAbrirModalGenero = document.getElementById("openModalGenero");
const inputNomeGenero = document.getElementById("nome-genero-input");
const genresTabsContainer = document.getElementById("genresTabs");
let filtroGeneroAtual = null;
const inputQuantidade = document.getElementById('quantidade');
const containerEtiquetas = document.getElementById('containerEtiquetas');
const labelEtiquetas = document.getElementById('labelEtiquetas');
const helperEtiquetas = document.getElementById('helperEtiquetas');
const inputIsbn = document.getElementById('isbn');

let generoIdParaExcluir = null;

function showToast(mensagem, tipo = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    const icon = tipo === 'success'
        ? '<i class="bi bi-check-circle-fill"></i>'
        : '<i class="bi bi-x-circle-fill"></i>';
    const titulo = tipo === 'success' ? 'Sucesso' : 'Erro';
    toast.innerHTML = `
        <div class="toast-icon-wrap">${icon}</div>
        <div class="toast-body">
            <div class="toast-title">${titulo}</div>
            <span class="toast-message">${mensagem}</span>
        </div>
        <button class="toast-close"><i class="bi bi-x-lg"></i></button>
        <div class="toast-progress"></div>
    `;
    container.appendChild(toast);
    const dismiss = () => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(calc(100% + 24px))';
        toast.style.transition = 'all 0.4s ease';
        setTimeout(() => toast.remove(), 400);
    };
    const timer = setTimeout(dismiss, 4000);
    toast.querySelector('.toast-close').addEventListener('click', () => {
        clearTimeout(timer);
        dismiss();
    });
}

btnAbrirCadastro.onclick = () => {
    areaListagem.style.display = "none";
    areaCadastro.style.display = "block";
};

btnCancelar.onclick = () => {
    areaCadastro.style.display = "none";
    areaListagem.style.display = "block";
};

btnAbrirModalGenero.onclick = () => {
    modalGenero.classList.add('ativo');
    document.body.style.overflow = 'hidden';
    renderizarListaGenerosModal();
};

const fecharModalG = () => {
    modalGenero.classList.remove('ativo');
    document.body.style.overflow = '';
};
document.getElementById("closeModalGenero").onclick = fecharModalG;
modalGenero.addEventListener('click', (e) => { if (e.target === modalGenero) fecharModalG(); });

async function openDeleteModal(id) {
    generoIdParaExcluir = id;
    try {
        const { data } = await supabaseClient.from('generos').select('nome').eq('id', id).single();
        if (data) document.getElementById('nomeGeneroExcluir').textContent = data.nome;
    } catch(e) {}
    document.getElementById('deleteModal').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}
function closeDeleteModal() {
    document.getElementById('deleteModal').classList.remove('ativo');
    document.body.style.overflow = '';
    generoIdParaExcluir = null;
}
function fecharDeleteGenero(event) {
    if (event && event.target !== document.getElementById('deleteModal')) return;
    closeDeleteModal();
}

document.getElementById('confirmDeleteBtn').onclick = async function() {
    if (!generoIdParaExcluir) return;

    try {

        const { data: generoParaDeletar } = await supabaseClient.from('generos').select('nome').eq('id', generoIdParaExcluir).single();

        if (generoParaDeletar) {
            const { data: livrosRelacionados } = await supabaseClient.from('livros').select('isbn').eq('genero', generoParaDeletar.nome);
            if (livrosRelacionados && livrosRelacionados.length > 0) {
                closeDeleteModal();
                return showToast(`Não é possível excluir. Existem ${livrosRelacionados.length} livro(s) neste gênero.`, "error");
            }
        }

        const { error } = await supabaseClient.from('generos').delete().eq('id', generoIdParaExcluir);
        if (error) throw error;

        showToast("Gênero excluído com sucesso!");
        closeDeleteModal();
        renderizarListaGenerosModal();
        carregarGenerosNoSelect();
        atualizarBarraDeGeneros();

    } catch (error) {
        showToast("Erro: " + error.message, "error");
        closeDeleteModal();
    }
};

window.onclick = (event) => {
    if (event.target == modalGenero) fecharModalG();
    if (event.target == document.getElementById('deleteModal')) closeDeleteModal();
    if (event.target == document.getElementById('deleteBookModal')) closeDeleteBookModal();
    if (event.target == document.getElementById('modalEtiquetas')) document.getElementById('modalEtiquetas').style.display = "none";
};

async function atualizarBarraDeGeneros() {
    try {
        const { data: generos, error: errG } = await supabaseClient.from('generos').select('*').order('nome');
        const { data: livros, error: errL } = await supabaseClient.from('livros').select('genero');
        if (errG || errL) throw new Error("Erro ao buscar dados");

        if (filtroGeneroAtual && !generos.some(g => g.nome === filtroGeneroAtual)) {
            filtroGeneroAtual = null;
            listarLivros();
        }

        montarFiltroGeneros(genresTabsContainer, {
            total: livros.length,
            generos: generos.map(g => ({ nome: g.nome, qtd: livros.filter(l => l.genero === g.nome).length })),
            selecionado: filtroGeneroAtual,
            aoSelecionar: nome => {
                filtroGeneroAtual = nome;
                listarLivros();
            }
        });
    } catch (e) { console.error(e); }
}

async function carregarGenerosNoSelect() {
    const { data, error } = await supabaseClient.from('generos').select('*');
    if (error) return;
    selectGenero.innerHTML = '<option value="">Selecione um gênero</option>';
    data.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g.nome;
        opt.textContent = g.nome;
        selectGenero.appendChild(opt);
    });
}

async function cadastrarNovoGenero() {
    const nome = inputNomeGenero.value.trim();
    if (!nome) return showToast("Digite um nome para o gênero!", "error");
    const { error } = await supabaseClient.from('generos').insert([{ nome }]);
    if (error) {
        showToast("Erro ao cadastrar: " + error.message, "error");
    } else {
        showToast("Gênero adicionado com sucesso!");
        inputNomeGenero.value = "";
        renderizarListaGenerosModal();
        carregarGenerosNoSelect();
        atualizarBarraDeGeneros();
    }
}

const btnSalvarGen = document.getElementById("btnSalvarGenero");
if(btnSalvarGen) btnSalvarGen.onclick = cadastrarNovoGenero;

async function renderizarListaGenerosModal() {
    const listaContainer = document.getElementById("listaGenerosContainer");
    const msgSemDados = document.getElementById("noDataMessageModal");
    if (!listaContainer) return;

    const { data: generos } = await supabaseClient.from('generos').select('*').order('nome');
    const { data: livros } = await supabaseClient.from('livros').select('genero');

    listaContainer.innerHTML = "";
    if (!generos || generos.length === 0) {
        if(msgSemDados) msgSemDados.style.display = "block";
        return;
    }
    if(msgSemDados) msgSemDados.style.display = "none";

    generos.forEach(g => {
        const qtdLivros = livros ? livros.filter(l => l.genero === g.nome).length : 0;
        const item = document.createElement('div');
        item.className = "genero-item-lista";
        item.innerHTML = `
            <div class="genero-info">
                <i class="bi bi-folder2-open"></i>
                <span class="genero-name">${g.nome}</span>
                <span class="genero-count">(${qtdLivros} livros)</span>
            </div>
            <button class="btn-del-genero" onclick="openDeleteModal(${g.id})">
                <i class="bi bi-trash3"></i>
            </button>
        `;
        listaContainer.appendChild(item);
    });
}

function formatarISBN(valor) {
    if (!valor) return "N/A";
    const v = valor.replace(/\D/g, '');
    if (v.length === 13) {
        return `${v.substring(0, 3)}-${v.substring(3, 5)}-${v.substring(5, 8)}-${v.substring(8, 12)}-${v.substring(12, 13)}`;
    }
    return valor;
}

async function listarLivros(filtro = filtroGeneroAtual) {
    try {

        let query = supabaseClient.from('livros').select('*, exemplares(id, status, codigo_rfid, codigo_interno)');

        if (filtro) query = query.eq('genero', filtro);

        const { data, error } = await query;
        if (error) throw error;

        bookTableBody.innerHTML = "";
        noDataMessage.style.display = (!data || data.length === 0) ? "block" : "none";

        if (!data) return;

        data.forEach(livro => {
            const total = livro.exemplares?.length || 0;
            const disponiveis = livro.exemplares?.filter(e => e.status === 'Disponível').length || 0;

            const tr = document.createElement('tr');
            tr.style.textAlign = "center";
            if (total > 0 && disponiveis === 0) tr.classList.add('livro-emprestado');

            tr.innerHTML = `
                <td>${livro.titulo || 'Sem Título'}</td>
                <td>${livro.autor || 'Sem Autor'}</td>
                <td><span class="badge-genero">${livro.genero || 'N/A'}</span></td>
                <td><span class="status-count">${disponiveis}/${total}</span></td>
                <td>
                    <button class="btn-tags" onclick='abrirModalEtiquetas(${JSON.stringify(livro).replace(/'/g, '&#39;')})'>
                        <i class="bi bi-tag"></i> ${total}
                    </button>
                </td>
                <td>
                    <div class="tabela-acoes">
                        ${(typeof temPermissao === 'function' && temPermissao('editar_acervo')) ? `
                        <button onclick="abrirEditarLivro('${livro.isbn}')" class="btn-edit" title="Editar livro">
                            <i class="bi bi-pencil"></i>
                        </button>
                        <button onclick="openDeleteBookModal('${livro.isbn}', '${(livro.titulo || '').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" class="btn-delete" title="Excluir livro">
                            <i class="bi bi-trash3"></i>
                        </button>
                        ` : '<span style="color:#999;font-size:.8rem">—</span>'}
                    </div>
                </td>
            `;
            bookTableBody.appendChild(tr);
        });
    } catch (err) {
        console.error("Erro ao listar livros:", err.message);
        showToast("Erro ao carregar livros da tabela.", "error");
    }
}

formLivro.onsubmit = async (e) => {
    e.preventDefault();
    const isbnLimpo = document.getElementById('isbn').value.replace(/\D/g, '');
    const dadosLivro = {
        isbn: isbnLimpo,
        titulo: document.getElementById('titulo').value,
        autor: document.getElementById('autor').value,
        edicao: document.getElementById('edicao').value,
        ano: parseInt(document.getElementById('ano').value),
        genero: selectGenero.value
    };

    const inputsRfid = Array.from(document.querySelectorAll('.input-rfid'));
    const inputsCodigo = Array.from(document.querySelectorAll('.input-codigo-interno'));

    const exemplares = inputsCodigo.map((inputCod, i) => ({
        isbn_vinculado: isbnLimpo,
        status: 'Disponível',
        codigo_rfid: inputsRfid[i]?.value.trim() || null,
        codigo_interno: inputCod.value.trim()
    }));

    try {

        const problema = await verificarEtiquetasLivres(supabaseClient, exemplares);
        if (problema) { alert(problema); return; }

        const { error: errL } = await supabaseClient.from('livros').insert([dadosLivro]);
        if (errL) {
            if (errL.code === '23505') { alert(`Já existe um livro cadastrado com o ISBN ${formatarISBN(isbnLimpo)}.`); return; }
            throw errL;
        }
        if (exemplares.length > 0) {
            const { error: errE } = await supabaseClient.from('exemplares').insert(exemplares);
            if (errE) {

                await supabaseClient.from('livros').delete().eq('isbn', isbnLimpo);
                throw errE;
            }
        }
        showToast("Livro cadastrado com sucesso!");
        if (typeof registrarHistorico === 'function')
            registrarHistorico(supabaseClient, 'cadastrou_livro',
                `Cadastrou o livro "${dadosLivro.titulo}" (ISBN: ${dadosLivro.isbn})`);
        formLivro.reset();
        areaCadastro.style.display = "none";
        areaListagem.style.display = "block";
        listarLivros();
        atualizarBarraDeGeneros();
    } catch (error) { alert("Erro: " + error.message); }
};

function abrirModalEtiquetas(livro) {
    const modal = document.getElementById("modalEtiquetas");
    const container = document.getElementById("modalEtiquetasGrid");
    document.getElementById("modalEtiquetasTitulo").textContent = livro.titulo;
    document.getElementById("modalTotalEtiquetas").textContent = `Total: ${livro.exemplares.length}`;
    container.innerHTML = "";
    livroEtiquetasAberto = livro;
    const podeTrocar = typeof temPermissao === 'function' && temPermissao('editar_acervo');
    livro.exemplares.forEach((ex, i) => {
        const rfid = ex.codigo_rfid || '—';
        const codInterno = ex.codigo_interno || '—';
        const btnTrocar = (podeTrocar && ex.id) ? `
                    <button type="button" class="btn-trocar-etiqueta" onclick="abrirTrocarEtiqueta(${i})" title="Etiqueta perdida ou danificada">
                        <i class="bi bi-arrow-left-right"></i> Trocar etiqueta
                    </button>` : '';
        container.innerHTML += `
            <div class="tag-card${ex.status === 'Emprestado' ? ' tag-emprestado' : ''}">
                <div class="tag-header">
                    <i class="bi bi-upc-scan" style="color: #103fec;"></i>
                    <span class="tag-code">${codInterno}</span>
                </div>
                <div class="tag-body">
                    <p>Exemplar #${i + 1}</p>
                    <p class="tag-rfid-info"><i class="bi bi-broadcast"></i> RFID: ${rfid}</p>
                    <span class="${ex.status === 'Emprestado' ? 'badge-emprestado' : 'badge-disponivel'}">${ex.status || 'Disponível'}</span>
                    ${btnTrocar}
                </div>
            </div>
        `;
    });
    modal.style.display = "flex";
}

let livroEtiquetasAberto = null;
let exemplarTrocando     = null;

function abrirTrocarEtiqueta(indice) {
    const ex = livroEtiquetasAberto?.exemplares?.[indice];
    if (!ex) return;
    exemplarTrocando = ex;
    document.getElementById('trocarEtiquetaLivro').textContent =
        `${livroEtiquetasAberto.titulo || 'Livro'} · ${ex.codigo_interno || 'sem código interno'}`;
    document.getElementById('trocarEtiquetaAtual').value = ex.codigo_rfid || 'nenhuma';
    const input = document.getElementById('trocarEtiquetaNova');
    input.value = '';
    document.getElementById('trocarEtiquetaErro').textContent = '';
    document.getElementById('modalTrocarEtiqueta').classList.add('ativo');
    setTimeout(() => input.focus(), 150);
}

function fecharTrocarEtiqueta(event) {
    const modal = document.getElementById('modalTrocarEtiqueta');
    if (event && event.target !== modal) return;
    modal.classList.remove('ativo');
    exemplarTrocando = null;
}

async function salvarTrocaEtiqueta(event) {
    event.preventDefault();
    const ex   = exemplarTrocando;
    const nova = document.getElementById('trocarEtiquetaNova').value.replace(/\D/g, '');
    const erro = document.getElementById('trocarEtiquetaErro');
    erro.textContent = '';
    if (!ex) return;
    if (!nova) { erro.textContent = 'Aproxime a nova etiqueta do leitor ou digite o número dela.'; return; }
    if (nova === ex.codigo_rfid) { erro.textContent = 'Essa já é a etiqueta atual deste exemplar.'; return; }

    const btn = document.getElementById('btnSalvarTrocaEtiqueta');
    btn.disabled = true;
    try {

        const { data: emUso, error: errBusca } = await supabaseClient
            .from('exemplares')
            .select('id, codigo_interno, livros(titulo)')
            .eq('codigo_rfid', nova)
            .neq('id', ex.id)
            .limit(1);
        if (errBusca) throw errBusca;
        if (emUso && emUso.length) {
            const outro = emUso[0];
            erro.textContent = `Essa etiqueta já está no exemplar ${outro.codigo_interno || ''} do livro "${outro.livros?.titulo || '—'}". Use outra etiqueta.`;
            return;
        }

        const { error } = await supabaseClient
            .from('exemplares')
            .update({ codigo_rfid: nova })
            .eq('id', ex.id);
        if (error) {
            if (error.code === '23505') { erro.textContent = 'Essa etiqueta já está cadastrada em outro exemplar.'; return; }
            throw error;
        }

        const antiga = ex.codigo_rfid || 'nenhuma';
        if (typeof registrarHistorico === 'function')
            registrarHistorico(supabaseClient, 'trocou_etiqueta_livro',
                `Trocou a etiqueta RFID do exemplar ${ex.codigo_interno || ex.id} do livro "${livroEtiquetasAberto.titulo}": ${antiga} → ${nova}`);

        ex.codigo_rfid = nova;
        fecharTrocarEtiqueta();
        abrirModalEtiquetas(livroEtiquetasAberto);
        showToast('Etiqueta trocada com sucesso!');
        listarLivros();
    } catch (e) {
        erro.textContent = 'Erro ao trocar a etiqueta: ' + (e.message || e);
    } finally {
        btn.disabled = false;
    }
}

inputQuantidade.addEventListener('input', function() {
    const qtd = parseInt(this.value);
    containerEtiquetas.innerHTML = '';
    if (qtd > 0 && qtd <= 50) {
        labelEtiquetas.style.display = 'block';
        helperEtiquetas.style.display = 'block';

        const btnAutoContainer = document.createElement('div');
        btnAutoContainer.style.cssText = 'width:100%; margin-bottom:10px; display:flex; gap:8px; align-items:center;';
        btnAutoContainer.innerHTML = `
            <button type="button" class="btn-gerar-codigo" onclick="preencherCodigosAuto()">
                <i class="bi bi-lightning-charge"></i> Gerar códigos internos
            </button>
            <span style="font-size:0.82rem; color:#888;">Os códigos LIV-XXXX são gerados automaticamente</span>
        `;
        containerEtiquetas.appendChild(btnAutoContainer);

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
            containerEtiquetas.appendChild(grupo);
        }

        preencherCodigosAuto();
    } else {
        labelEtiquetas.style.display = 'none';
        helperEtiquetas.style.display = 'none';
    }
});

if (inputIsbn) {
    inputIsbn.addEventListener('input', (e) => {
        let v = e.target.value.replace(/\D/g, '').slice(0, 13);
        let f = '';
        if (v.length > 0) f += v.substring(0, 3);
        if (v.length > 3) f += '-' + v.substring(3, 5);
        if (v.length > 5) f += '-' + v.substring(5, 8);
        if (v.length > 8) f += '-' + v.substring(8, 12);
        if (v.length > 12) f += '-' + v.substring(12, 13);
        e.target.value = f;
    });
}

let isbnParaExcluir = null;

function openDeleteBookModal(isbn, titulo) {
    isbnParaExcluir = isbn;
    document.getElementById('nomeLivroExcluir').textContent = titulo;
    document.getElementById('isbnLivroExcluirInfo').textContent = 'ISBN: ' + isbn;
    document.getElementById('deleteBookModal').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}
function closeDeleteBookModal() {
    document.getElementById('deleteBookModal').classList.remove('ativo');
    document.body.style.overflow = '';
    isbnParaExcluir = null;
}
function fecharDeleteLivro(event) {
    if (event && event.target !== document.getElementById('deleteBookModal')) return;
    closeDeleteBookModal();
}

const btnConfirmDeleteBook = document.getElementById('confirmDeleteBookBtn');

if (btnConfirmDeleteBook) {
    btnConfirmDeleteBook.onclick = async function() {
        if (!isbnParaExcluir) return;

        try {

            const bloqueio = await verificarExclusaoLivro(supabaseClient, isbnParaExcluir);
            if (bloqueio) {
                showToast(bloqueio, "error");
                closeDeleteBookModal();
                return;
            }

            const { error: errEx } = await supabaseClient
                .from('exemplares')
                .delete()
                .eq('isbn_vinculado', isbnParaExcluir);

            if (errEx) throw errEx;

            const { error: errLivro } = await supabaseClient
                .from('livros')
                .delete()
                .eq('isbn', isbnParaExcluir);

            if (errLivro) throw errLivro;

            showToast("Livro e exemplares excluídos com sucesso!");
            closeDeleteBookModal();
            listarLivros();
            atualizarBarraDeGeneros();

        } catch (error) {
            showToast("Erro ao excluir livro: " + error.message, "error");
            closeDeleteBookModal();
        }
    };
} else {
    console.warn("Aviso: Botão 'confirmDeleteBookBtn' não encontrado no HTML.");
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

function normalizarTexto(str) {
    return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

const searchInput = document.getElementById('searchInput');
if (searchInput) {
    searchInput.addEventListener('input', () => {
        const termo = normalizarTexto(searchInput.value);
        const linhas = bookTableBody.querySelectorAll('tr');
        let visiveis = 0;
        linhas.forEach(tr => {
            const texto = normalizarTexto(tr.textContent);
            const mostra = !termo || texto.includes(termo);
            tr.style.display = mostra ? '' : 'none';
            if (mostra) visiveis++;
        });
        noDataMessage.style.display = (visiveis === 0) ? 'block' : 'none';
        noDataMessage.textContent = termo ? `Nenhum livro encontrado para "${searchInput.value}"` : 'Nenhum livro registrado';
    });
}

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
    const inputs = containerEtiquetas.querySelectorAll('.input-codigo-interno');
    if (!inputs.length) return;

    let proximo = await gerarProximoCodigo();

    inputs.forEach(input => {
        input.value = `LIV-${String(proximo).padStart(4, '0')}`;
        proximo++;
    });
}

carregarGenerosNoSelect();
listarLivros();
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

async function abrirEditarLivro(isbn) {
    try {
        const { data, error } = await supabaseClient.from('livros').select('*').eq('isbn', isbn).single();
        if (error || !data) { showToast('Erro ao carregar livro.', 'error'); return; }

        document.getElementById('editIsbn').value = isbn;
        document.getElementById('editIsbnLabel').textContent = 'ISBN: ' + isbn;
        document.getElementById('editTitulo').value = data.titulo || '';
        document.getElementById('editAutor').value  = data.autor  || '';
        document.getElementById('editEdicao').value = data.edicao || '';
        document.getElementById('editAno').value    = data.ano    || '';

        const { data: generos } = await supabaseClient.from('generos').select('*').order('nome');
        const sel = document.getElementById('editGenero');
        sel.innerHTML = '<option value="">Selecione...</option>';
        (generos || []).forEach(g => {
            const opt = document.createElement('option');
            opt.value = g.nome; opt.textContent = g.nome;
            if (g.nome === data.genero) opt.selected = true;
            sel.appendChild(opt);
        });

        document.getElementById('modalEditarLivro').classList.add('ativo');
        document.body.style.overflow = 'hidden';
    } catch(e) { showToast('Erro ao abrir edição.', 'error'); }
}

function fecharEditarLivro(event) {
    if (event && event.target !== document.getElementById('modalEditarLivro')) return;
    document.getElementById('modalEditarLivro').classList.remove('ativo');
    document.body.style.overflow = '';
}

document.addEventListener('DOMContentLoaded', () => {
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
    const form = document.getElementById('formEditarLivro');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const isbn = document.getElementById('editIsbn').value;
        const payload = {
            titulo: document.getElementById('editTitulo').value.trim(),
            autor:  document.getElementById('editAutor').value.trim(),
            edicao: document.getElementById('editEdicao').value.trim(),
            ano:    parseInt(document.getElementById('editAno').value) || null,
            genero: document.getElementById('editGenero').value,
        };
        const btn = e.target.querySelector('button[type=submit]');
        btn.disabled = true;
        const { error } = await supabaseClient.from('livros').update(payload).eq('isbn', isbn);
        btn.disabled = false;
        if (error) { showToast('Erro ao salvar: ' + error.message, 'error'); }
        else {
            showToast('Livro atualizado com sucesso!');
            fecharEditarLivro();
            listarLivros();
            atualizarBarraDeGeneros();
        }
    });
});
