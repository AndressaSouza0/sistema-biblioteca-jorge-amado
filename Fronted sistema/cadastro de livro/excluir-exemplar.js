(function () {
    let alvo = null;

    const css = document.createElement('style');
    css.textContent = `
    .btn-excluir-exemplar{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;
        margin-top:8px;padding:7px 10px;border:1.5px solid #f5c2c0;border-radius:8px;background:#fff5f5;
        color:#d93025;font-size:.78rem;font-weight:700;cursor:pointer;transition:background .2s,border-color .2s}
    .btn-excluir-exemplar:hover{background:#fde8e8;border-color:#e53e3e}
    .ex-motivos{border:none;margin:14px 0 6px;padding:0;text-align:left}
    .ex-motivos legend{font-size:.8rem;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:.4px;margin-bottom:8px}
    .ex-motivos label,.ex-confirma{display:flex;align-items:center;gap:8px;font-size:.9rem;color:#374151;
        padding:6px 0;cursor:pointer;line-height:1.4}
    .ex-aviso{display:none;text-align:left;background:#fff5f5;border-left:4px solid #e53e3e;border-radius:8px;
        padding:10px 12px;margin:10px 0;font-size:.85rem;color:#5f6368;line-height:1.5}
    .ex-confirma{display:none;font-weight:600}
    html.modo-noturno .btn-excluir-exemplar{background:#3a2323;border-color:#6b2f2f;color:#fca5a5}
    html.modo-noturno .btn-excluir-exemplar:hover{background:#4a2a2a}
    html.modo-noturno .ex-motivos legend,html.modo-noturno .ex-motivos label,html.modo-noturno .ex-confirma{color:#e2e8f0}
    html.modo-noturno .ex-aviso{background:#3a2323;color:#cbd5e1}`;
    document.head.appendChild(css);

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.id = 'modalExcluirExemplar';
    modal.style.zIndex = '100000';
    modal.innerHTML = `
        <div class="modal-card-sair">
            <div class="modal-icone-sair"><i class="bi bi-trash3"></i></div>
            <h3>Excluir exemplar?</h3>
            <p>O exemplar sai do acervo e a quantidade de exemplares do livro diminui em 1.</p>
            <div class="modal-usuario-card">
                <i class="bi bi-upc-scan" style="color:#e53e3e; font-size:2rem"></i>
                <div>
                    <strong id="exLivro">—</strong>
                    <span id="exCodigo">—</span>
                </div>
            </div>
            <fieldset class="ex-motivos">
                <legend>Motivo *</legend>
                <label><input type="radio" name="exMotivo" value="Perdido pelo aluno"> Perdido pelo aluno</label>
                <label><input type="radio" name="exMotivo" value="Danificado ou inutilizável"> Danificado ou inutilizável</label>
                <label><input type="radio" name="exMotivo" value="Outro motivo"> Outro motivo</label>
            </fieldset>
            <div class="ex-aviso" id="exAviso">
                <strong>Este exemplar está emprestado.</strong> Ao excluir, os empréstimos ligados a ele podem
                ser apagados junto. Use só se o livro realmente foi perdido.
            </div>
            <label class="ex-confirma" id="exConfirma">
                <input type="checkbox" id="exConfirmaCheck"> Entendo e quero excluir mesmo assim
            </label>
            <p id="exErro" class="trocar-etiqueta-erro" role="alert"></p>
            <div class="modal-acoes">
                <button type="button" class="btn-modal-cancelar" id="exCancelar">Cancelar</button>
                <button type="button" class="btn-modal-sair" id="exConfirmar">
                    <i class="bi bi-trash3"></i> Excluir exemplar
                </button>
            </div>
        </div>`;
    document.body.appendChild(modal);

    const $ = id => document.getElementById(id);
    const emUso = ex => !!ex.status && ex.status !== 'Disponível';

    function fechar() {
        modal.classList.remove('ativo');
        alvo = null;
    }
    function mostrarErro(msg) { $('exErro').textContent = msg; }
    function exigirConfirmacao() {
        $('exAviso').style.display = 'block';
        $('exConfirma').style.display = 'flex';
    }

    function abrir(indice) {
        const livro = livroEtiquetasAberto;
        const ex = livro?.exemplares?.[indice];
        if (!ex || !ex.id) return;
        alvo = { ex, livro };
        $('exLivro').textContent = livro.titulo || 'Livro';
        $('exCodigo').textContent = `${ex.codigo_interno || 'sem código'} · RFID: ${ex.codigo_rfid || '—'}`;
        modal.querySelectorAll('input[name="exMotivo"]').forEach(r => r.checked = false);
        $('exConfirmaCheck').checked = false;
        $('exAviso').style.display = 'none';
        $('exConfirma').style.display = 'none';
        if (emUso(ex)) exigirConfirmacao();
        mostrarErro('');
        modal.classList.add('ativo');
    }

    async function confirmar() {
        if (!alvo) return;
        const { ex, livro } = alvo;
        mostrarErro('');

        const motivo = modal.querySelector('input[name="exMotivo"]:checked')?.value;
        if (!motivo) return mostrarErro('Escolha o motivo da exclusão.');

        const btn = $('exConfirmar');
        btn.disabled = true;
        try {

            const { data: todos, error: errBusca } = await supabaseClient
                .from('exemplares').select('id, status').eq('isbn_vinculado', livro.isbn);
            if (errBusca) throw errBusca;

            const atual = (todos || []).find(x => x.id === ex.id);
            if (!atual) return mostrarErro('Este exemplar já foi removido. Feche e abra as etiquetas de novo.');
            if ((todos || []).length <= 1)
                return mostrarErro('Este é o único exemplar do livro. Para remover tudo, use a lixeira do livro na lista.');

            if (emUso(atual) && !$('exConfirmaCheck').checked) {
                exigirConfirmacao();
                return mostrarErro('Este exemplar está emprestado. Marque a confirmação para continuar.');
            }

            const { error } = await supabaseClient.from('exemplares').delete().eq('id', ex.id);
            if (error) {
                if (error.code === '23503')
                    return mostrarErro('Não foi possível excluir: há empréstimos ligados a este exemplar.');
                throw error;
            }

            if (typeof registrarHistorico === 'function')
                registrarHistorico(supabaseClient, 'excluiu_exemplar',
                    `Excluiu o exemplar ${ex.codigo_interno || ex.id} (RFID: ${ex.codigo_rfid || 'nenhuma'}) do livro "${livro.titulo}". Motivo: ${motivo}`);

            livro.exemplares = livro.exemplares.filter(x => x.id !== ex.id);
            fechar();
            abrirModalEtiquetas(livro);
            showToast('Exemplar excluído com sucesso!');
            listarLivros();
        } catch (e) {
            mostrarErro('Erro ao excluir o exemplar: ' + (e.message || e));
        } finally {
            btn.disabled = false;
        }
    }

    $('exCancelar').addEventListener('click', fechar);
    $('exConfirmar').addEventListener('click', confirmar);
    modal.addEventListener('click', e => { if (e.target === modal) fechar(); });

    function injetarBotoes() {
        const grid = $('modalEtiquetasGrid');
        if (!grid || typeof livroEtiquetasAberto === 'undefined' || !livroEtiquetasAberto) return;
        if (!(typeof temPermissao === 'function' && temPermissao('editar_acervo'))) return;

        grid.querySelectorAll('.tag-card').forEach((card, i) => {
            if (card.querySelector('.btn-excluir-exemplar')) return;
            const ex = livroEtiquetasAberto.exemplares[i];
            const corpo = card.querySelector('.tag-body');
            if (!ex || !ex.id || !corpo) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-excluir-exemplar';
            btn.title = 'Perdido, danificado ou fora do acervo';
            btn.innerHTML = '<i class="bi bi-trash3"></i> Excluir exemplar';
            btn.addEventListener('click', () => abrir(i));
            corpo.appendChild(btn);
        });
    }

    const grid = $('modalEtiquetasGrid');
    if (grid) new MutationObserver(injetarBotoes).observe(grid, { childList: true });
})();
