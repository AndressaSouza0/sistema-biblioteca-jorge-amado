const { supabase } = require('./notificacoes');

const DIAS_RENOVACAO   = 30;
const EXPIRA_CONVERSA  = 10 * 60 * 1000;
const MAX_TENTATIVAS_RA = 3;

const GATILHOS = /^(oi+|ol[aá]|bom dia|boa tarde|boa noite|menu|ajuda|renovar|renova[cç][aã]o|empr[eé]stimos?|devolu[cç][aã]o|livros?|biblioteca)(?![\p{L}\d])/iu;

const conversas = new Map();

function hojeStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function somarDias(dataStr, dias) {
    const d = new Date(dataStr + 'T12:00:00');
    d.setDate(d.getDate() + dias);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatarData(dataStr) {
    const [ano, mes, dia] = dataStr.split('-');
    return `${dia}/${mes}/${ano}`;
}

function diasAte(dataStr) {
    const hoje = new Date(hojeStr() + 'T12:00:00');
    const data = new Date(dataStr + 'T12:00:00');
    return Math.round((data - hoje) / (1000 * 60 * 60 * 24));
}

function mesmoTelefone(a, b) {
    const da = String(a || '').replace(/\D/g, '');
    const db = String(b || '').replace(/\D/g, '');
    if (da.length < 8 || db.length < 8) return false;
    return da.slice(-8) === db.slice(-8);
}

async function telefoneDoRemetente(client, msg) {
    if (msg.from.endsWith('@c.us')) return msg.from.replace('@c.us', '');
    try {
        const [info] = await client.getContactLidAndPhone([msg.from]);
        if (info?.pn) return info.pn.replace(/@.*/, '');
    } catch {}
    try {
        const contato = await msg.getContact();
        if (contato?.number) return contato.number;
    } catch {}
    return null;
}

function rotuloPrazo(dataPrevista) {
    const dias = diasAte(dataPrevista);
    if (dias > 1)   return `faltam ${dias} dias`;
    if (dias === 1) return 'é amanhã';
    if (dias === 0) return 'é *hoje*';
    return `⚠️ atrasado há ${-dias} dia(s)`;
}

async function buscarEmprestimosAtivos(ra) {
    const { data: emprestimos, error } = await supabase
        .from('emprestimos')
        .select('id, data_prevista, exemplares(livros(titulo))')
        .eq('aluno_ra', ra)
        .eq('status', 'Ativo')
        .order('data_prevista', { ascending: true });
    if (error) throw error;
    if (!emprestimos.length) return [];

    const { data: pendentes, error: errPend } = await supabase
        .from('renovacoes')
        .select('emprestimo_id')
        .eq('status', 'Pendente')
        .in('emprestimo_id', emprestimos.map(e => e.id));
    if (errPend) throw errPend;

    const idsPendentes = new Set(pendentes.map(p => p.emprestimo_id));
    return emprestimos.map(e => ({
        id: e.id,
        titulo: e.exemplares?.livros?.titulo || 'Livro',
        dataPrevista: e.data_prevista,
        pendente: idsPendentes.has(e.id)
    }));
}

function montarLista(nomeAluno, emprestimos) {
    let texto = `Olá, *${nomeAluno.split(' ')[0]}*! 📚\n\nSeus livros emprestados:\n\n`;
    emprestimos.forEach((e, i) => {
        texto += `*${i + 1}.* ${e.titulo}\n`;
        texto += `     📅 Devolver até *${formatarData(e.dataPrevista)}* (${rotuloPrazo(e.dataPrevista)})\n`;
        if (e.pendente) texto += `     ⏳ Renovação aguardando aprovação\n`;
        texto += '\n';
    });
    texto += 'Para pedir a *renovação* de um livro, digite o *número* dele.\nDigite *sair* para encerrar.';
    return texto;
}

async function etapaRa(client, msg, conversa, texto) {
    const ra = texto.replace(/\s/g, '');
    const { data: aluno, error } = await supabase
        .from('alunos')
        .select('ra, nome_aluno, telefone')
        .eq('ra', ra)
        .maybeSingle();

    if (error || !aluno) {
        conversa.tentativas++;
        if (conversa.tentativas >= MAX_TENTATIVAS_RA) {
            conversas.delete(msg.from);
            return msg.reply('Não encontrei esse RA. Confira com a biblioteca e depois mande *oi* para tentar de novo.');
        }
        return msg.reply('Não encontrei esse RA. 🤔 Confira e digite de novo, com os três zeros no início e o SP no final.\nExemplo: ```000123456789SP```');
    }

    const telefone = await telefoneDoRemetente(client, msg);
    if (!mesmoTelefone(telefone, aluno.telefone)) {
        conversas.delete(msg.from);
        return msg.reply(
            'Este RA não está cadastrado com este número de WhatsApp. 🔒\n\n' +
            'Por segurança, só o número cadastrado pode consultar os empréstimos. ' +
            'Procure a biblioteca para atualizar seu telefone.'
        );
    }

    const emprestimos = await buscarEmprestimosAtivos(aluno.ra);
    if (!emprestimos.length) {
        conversas.delete(msg.from);
        return msg.reply(`Olá, *${aluno.nome_aluno.split(' ')[0]}*! Você não tem livros emprestados no momento. 📚`);
    }

    conversa.aluno = aluno;
    conversa.emprestimos = emprestimos;
    conversa.etapa = 'escolher_livro';
    return msg.reply(montarLista(aluno.nome_aluno, emprestimos));
}

async function etapaEscolherLivro(msg, conversa, texto) {
    const indice = parseInt(texto, 10) - 1;
    const escolhido = conversa.emprestimos[indice];
    if (!escolhido || !/^\d+$/.test(texto)) {
        return msg.reply(`Digite um número de *1* a *${conversa.emprestimos.length}*, ou *sair* para encerrar.`);
    }
    if (escolhido.pendente) {
        return msg.reply(
            `O livro *${escolhido.titulo}* já tem um pedido de renovação aguardando a bibliotecária. ⏳\n\n` +
            'Escolha outro número ou digite *sair*.'
        );
    }

    const base = escolhido.dataPrevista > hojeStr() ? escolhido.dataPrevista : hojeStr();
    escolhido.novaData = somarDias(base, DIAS_RENOVACAO);
    conversa.escolhido = escolhido;
    conversa.etapa = 'confirmar';
    return msg.reply(
        `Renovar *${escolhido.titulo}*?\n\n` +
        `📅 Devolução atual: ${formatarData(escolhido.dataPrevista)}\n` +
        `📅 Nova devolução: *${formatarData(escolhido.novaData)}*\n\n` +
        'Responda *1* para confirmar ou *2* para cancelar.'
    );
}

async function etapaConfirmar(msg, conversa, texto) {
    const resposta = texto.toLowerCase();
    if (['2', 'nao', 'não', 'n', 'cancelar'].includes(resposta)) {
        conversa.etapa = 'escolher_livro';
        return msg.reply('Renovação cancelada. Digite o número de outro livro ou *sair* para encerrar.');
    }
    if (!['1', 'sim', 's', 'confirmar'].includes(resposta)) {
        return msg.reply('Responda *1* para confirmar ou *2* para cancelar.');
    }

    const e = conversa.escolhido;
    const { error } = await supabase.from('renovacoes').insert([{
        emprestimo_id: e.id,
        data_prevista_atual: e.dataPrevista,
        nova_data_prevista: e.novaData
    }]);

    conversas.delete(msg.from);
    if (error) {
        if (error.code === '23505') {
            return msg.reply(`O livro *${e.titulo}* já tem um pedido de renovação aguardando aprovação. ⏳`);
        }
        console.error('Erro ao registrar renovação:', error.message);
        return msg.reply('Não consegui registrar o pedido agora. 😕 Tente de novo mais tarde ou procure a biblioteca.');
    }

    console.log(`🔁 Pedido de renovação: ${conversa.aluno.nome_aluno} — "${e.titulo}" até ${e.novaData}`);
    return msg.reply(
        '✅ Pedido de renovação enviado!\n\n' +
        `📖 ${e.titulo}\n` +
        `📅 Nova devolução: *${formatarData(e.novaData)}*\n\n` +
        'A bibliotecária vai analisar e você recebe a confirmação aqui. ' +
        'Até lá, vale a data de devolução atual.'
    );
}

async function tratarMensagem(client, msg) {
    if (msg.fromMe || msg.type !== 'chat') return;
    if (msg.from.endsWith('@g.us') || msg.from === 'status@broadcast') return;

    const texto = (msg.body || '').trim();
    let conversa = conversas.get(msg.from);
    if (conversa && Date.now() - conversa.atualizado > EXPIRA_CONVERSA) {
        conversas.delete(msg.from);
        conversa = null;
    }

    if (!conversa) {
        if (!GATILHOS.test(texto)) return;
        conversas.set(msg.from, { etapa: 'ra', tentativas: 0, atualizado: Date.now() });
        return msg.reply(
            'Olá! 👋 Sou o assistente da *Biblioteca Jorge Amado*.\n\n' +
            'Aqui você vê a data de devolução dos seus livros e pode pedir a *renovação* do empréstimo.\n\n' +
            'Para começar, digite o seu *RA* completo: os *três zeros* no início, os números e o *SP* no final, tudo junto, sem espaços.\n\n' +
            'Exemplo:\n```000123456789SP```'
        );
    }

    conversa.atualizado = Date.now();
    if (/^(sair|encerrar|fim|0)$/i.test(texto)) {
        conversas.delete(msg.from);
        return msg.reply('Atendimento encerrado. Quando precisar, é só mandar *oi*. 📚');
    }

    try {
        if (conversa.etapa === 'ra')             return await etapaRa(client, msg, conversa, texto);
        if (conversa.etapa === 'escolher_livro') return await etapaEscolherLivro(msg, conversa, texto);
        if (conversa.etapa === 'confirmar')      return await etapaConfirmar(msg, conversa, texto);
    } catch (err) {
        console.error('Erro no atendimento automático:', err.message);
        conversas.delete(msg.from);
        return msg.reply('Tive um problema para consultar o sistema. 😕 Tente de novo mais tarde mandando *oi*.');
    }
}

module.exports = { tratarMensagem };
