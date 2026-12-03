async function verificarEtiquetasLivres(supabaseClient, exemplares) {
    const tags    = exemplares.map(e => e.codigo_rfid).filter(Boolean);
    const codigos = exemplares.map(e => e.codigo_interno).filter(Boolean);

    const repetida = tags.find((t, i) => tags.indexOf(t) !== i);
    if (repetida) return `A tag RFID ${repetida} foi informada em mais de um exemplar. Cada exemplar precisa de uma tag diferente.`;
    const codRepetido = codigos.find((c, i) => codigos.indexOf(c) !== i);
    if (codRepetido) return `O código ${codRepetido} foi informado em mais de um exemplar.`;

    const filtros = [];
    if (tags.length)    filtros.push(`codigo_rfid.in.(${tags.map(t => `"${t}"`).join(',')})`);
    if (codigos.length) filtros.push(`codigo_interno.in.(${codigos.map(c => `"${c}"`).join(',')})`);
    if (!filtros.length) return null;

    const { data, error } = await supabaseClient
        .from('exemplares')
        .select('codigo_rfid, codigo_interno, livros(titulo)')
        .or(filtros.join(','));
    if (error) throw error;
    if (!data || !data.length) return null;

    const ex = data[0];
    const titulo = ex.livros?.titulo ? `"${ex.livros.titulo}"` : 'outro livro';
    if (ex.codigo_rfid && tags.includes(ex.codigo_rfid))
        return `A tag RFID ${ex.codigo_rfid} já está no livro ${titulo} (${ex.codigo_interno || 'sem código'}). Use outra tag ou exclua aquele exemplar antes.`;
    return `O código ${ex.codigo_interno} já está no livro ${titulo}. Clique em "Gerar códigos internos" para gerar novos.`;
}

async function verificarExclusaoLivro(supabaseClient, isbn) {
    const { data: exemplares, error } = await supabaseClient
        .from('exemplares')
        .select('id')
        .eq('isbn_vinculado', isbn);
    if (error) throw error;
    if (!exemplares || !exemplares.length) return null;

    const { data: ativos, error: errAtivos } = await supabaseClient
        .from('emprestimos')
        .select('id')
        .eq('status', 'Ativo')
        .in('exemplar_id', exemplares.map(e => e.id));
    if (errAtivos) throw errAtivos;
    if (ativos && ativos.length)
        return `Este livro tem ${ativos.length} exemplar(es) emprestado(s) agora. Registre a devolução antes de excluir.`;
    return null;
}

window.verificarEtiquetasLivres = verificarEtiquetasLivres;
window.verificarExclusaoLivro   = verificarExclusaoLivro;
