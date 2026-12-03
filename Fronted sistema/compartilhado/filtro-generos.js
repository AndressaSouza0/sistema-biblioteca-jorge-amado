function montarFiltroGeneros(container, opcoes) {
    const { total, generos, selecionado, aoSelecionar } = opcoes;

    const selecionar = nome => {
        montarFiltroGeneros(container, { ...opcoes, selecionado: nome });
        aoSelecionar(nome);
    };

    const btnTodos = document.createElement('button');
    btnTodos.type = 'button';
    btnTodos.className = `tab-item ${selecionado ? '' : 'active'}`;
    btnTodos.textContent = `Todos (${total})`;
    btnTodos.onclick = () => selecionar(null);

    const atual = generos.find(g => g.nome === selecionado);

    const filtro = document.createElement('div');
    filtro.className = 'filtro-genero';

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = `tab-item filtro-genero-botao ${atual ? 'active' : ''}`;
    botao.setAttribute('aria-haspopup', 'listbox');
    botao.setAttribute('aria-expanded', 'false');
    botao.innerHTML = '<i class="bi bi-funnel"></i><span></span><i class="bi bi-chevron-down filtro-genero-seta"></i>';
    botao.querySelector('span').textContent = atual ? `${atual.nome} (${atual.qtd})` : 'Filtrar por gênero';

    const lista = document.createElement('div');
    lista.className = 'filtro-genero-lista';
    lista.setAttribute('role', 'listbox');
    lista.setAttribute('aria-label', 'Gêneros');
    lista.hidden = true;

    [...generos]
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
        .forEach(g => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = `filtro-genero-opcao ${g.nome === selecionado ? 'active' : ''}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', String(g.nome === selecionado));
            item.innerHTML = '<span></span><small></small>';
            item.querySelector('span').textContent = g.nome;
            item.querySelector('small').textContent = g.qtd;
            item.onclick = () => selecionar(g.nome);
            lista.appendChild(item);
        });

    if (!generos.length) {
        const vazio = document.createElement('p');
        vazio.className = 'filtro-genero-vazio';
        vazio.textContent = 'Nenhum gênero cadastrado';
        lista.appendChild(vazio);
    }

    botao.onclick = () => {
        const abrir = lista.hidden;
        fecharFiltrosGeneros();
        if (!abrir) return;
        lista.hidden = false;
        botao.setAttribute('aria-expanded', 'true');
        filtro.classList.add('aberto');
        lista.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    };

    filtro.append(botao, lista);
    container.replaceChildren(btnTodos, filtro);
}

function fecharFiltrosGeneros() {
    document.querySelectorAll('.filtro-genero.aberto').forEach(filtro => {
        filtro.classList.remove('aberto');
        filtro.querySelector('.filtro-genero-lista').hidden = true;
        filtro.querySelector('.filtro-genero-botao').setAttribute('aria-expanded', 'false');
    });
}

document.addEventListener('click', e => {
    if (!e.target.closest('.filtro-genero')) fecharFiltrosGeneros();
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharFiltrosGeneros();
});
