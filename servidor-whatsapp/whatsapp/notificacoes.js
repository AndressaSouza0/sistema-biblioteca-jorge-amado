const cron = require('node-cron');
const { supabase, SUPABASE_URL } = require('../banco');
const { enviarTexto } = require('./envio');

const REGRAS_NOTIFICACAO = [
    { tipo: 'lembrete_3d',   de: -3, ate: -1 },
    { tipo: 'lembrete_hoje', de:  0, ate:  0 },
    { tipo: 'atraso_7d',     de:  7, ate: 13 },
    { tipo: 'atraso_14d',    de: 14, ate: 20 },
    { tipo: 'atraso_21d',    de: 21, ate: 27 },
    { tipo: 'atraso_28d',    de: 28, ate: Infinity },
];

let processando = false;

function formatarNumero(numero) {
    const digitos = String(numero).replace(/\D/g, '');
    if (digitos.length === 11 || digitos.length === 10) return `55${digitos}`;
    if (digitos.length === 13 || digitos.length === 12) return digitos;
    return null;
}

function formatarData(dateStr) {
    if (!dateStr) return '';
    const [ano, mes, dia] = dateStr.split('-');
    return `${dia}/${mes}/${ano}`;
}

function diffDias(dataStr) {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const data = new Date(dataStr + 'T00:00:00');
    return Math.floor((hoje - data) / (1000 * 60 * 60 * 24));
}

function montarMensagem(tipo, nomeAluno, tituloLivro, dataPrevista) {
    const dataFmt = formatarData(dataPrevista);

    if (tipo === 'lembrete_3d') {
        const faltam = -diffDias(dataPrevista);
        const prazo  = faltam === 1 ? 'amanhã' : `em ${faltam} dias`;
        return (
            `Olá, *${nomeAluno}*! ⏰\n\n` +
            `Lembrete da *Biblioteca Jorge Amado*:\n\n` +
            `O livro *"${tituloLivro}"* deve ser devolvido *${prazo}* (${dataFmt}).\n\n` +
            `Não esqueça! 📚`
        );
    }
    if (tipo === 'lembrete_hoje') {
        return (
            `Olá, *${nomeAluno}*! 🔔\n\n` +
            `Atenção! Hoje é o *último dia* para devolver o livro *"${tituloLivro}"* na *Biblioteca Jorge Amado*.\n\n` +
            `📅 Prazo: *${dataFmt}*\n\n` +
            `Contamos com você! 📚`
        );
    }

    const diasAtraso = diffDias(dataPrevista);
    return (
        `Olá, *${nomeAluno}*! ⚠️\n\n` +
        `Aviso da *Biblioteca Jorge Amado*:\n\n` +
        `O livro *"${tituloLivro}"* está em atraso há *${diasAtraso} dia(s)*.\n\n` +
        `Por favor, devolva o quanto antes para evitar bloqueio do seu cadastro.`
    );
}

async function jaEnviou(emprestimoId, tipo) {
    const { data } = await supabase
        .from('notificacoes_enviadas')
        .select('id')
        .eq('emprestimo_id', emprestimoId)
        .eq('tipo', tipo)
        .limit(1);
    return data && data.length > 0;
}

async function registrarEnvio(emprestimoId, tipo, status) {
    await supabase.from('notificacoes_enviadas').insert([{
        emprestimo_id: emprestimoId,
        tipo,
        status
    }]);
}

async function enviarNotificacao(client, emp, tipo, salvarHistorico) {
    const nome    = emp.alunos?.nome_aluno || 'Aluno';
    const telefone = emp.alunos?.telefone;
    const titulo  = emp.exemplares?.livros?.titulo || 'livro';

    if (!telefone) return false;

    const numero = formatarNumero(telefone);
    if (!numero) return false;

    const texto = montarMensagem(tipo, nome, titulo, emp.data_prevista);

    try {
        await enviarTexto(client, numero, texto);
        await registrarEnvio(emp.id, tipo, 'enviado');
        salvarHistorico({
            nomeAluno: nome, numero, tipo,
            status: 'enviado', data: new Date().toISOString()
        });
        console.log(`  ✅ ${tipo} → ${nome} (${numero})`);
        return true;
    } catch (err) {

        console.error(`  ❌ ${tipo} → ${nome}: ${err.message}`);
        return false;
    }
}

async function processarNotificacoes(client, estado, salvarHistorico) {
    if (estado !== 'conectado') {
        console.log('⏸️  WhatsApp desconectado — notificações adiadas.');
        return;
    }
    if (processando) return;
    processando = true;
    try {
        await verificarEmprestimos(client, salvarHistorico);
    } finally {
        processando = false;
    }
}

async function verificarEmprestimos(client, salvarHistorico) {
    console.log('\n📋 Verificando notificações automáticas...');

    const { data: emprestimos, error } = await supabase
        .from('emprestimos')
        .select('id, data_prevista, alunos(nome_aluno, telefone), exemplares(livros(titulo))')
        .eq('status', 'Ativo');

    if (error) {
        console.error('Erro ao buscar empréstimos:', error.message);
        return;
    }

    if (!emprestimos || emprestimos.length === 0) {
        console.log('  Nenhum empréstimo ativo.');
        return;
    }

    let enviados = 0;

    for (const emp of emprestimos) {
        const diasPassados = diffDias(emp.data_prevista);

        const regra = REGRAS_NOTIFICACAO.find(r => diasPassados >= r.de && diasPassados <= r.ate);
        if (!regra) continue;
        if (await jaEnviou(emp.id, regra.tipo)) continue;

        if (await enviarNotificacao(client, emp, regra.tipo, salvarHistorico)) enviados++;

        await new Promise(r => setTimeout(r, 2000));
    }

    console.log(`📊 ${enviados} notificação(ões) enviada(s).\n`);
}

function iniciar(client, getEstado, salvarHistorico) {

    cron.schedule('0 8 * * *', async () => {
        console.log(`\n⏰ [${new Date().toLocaleString('pt-BR')}] Cron de notificações disparado.`);
        await processarNotificacoes(client, getEstado(), salvarHistorico);
    });

    cron.schedule('0 14 * * *', async () => {
        console.log(`\n⏰ [${new Date().toLocaleString('pt-BR')}] Verificação extra de notificações.`);
        await processarNotificacoes(client, getEstado(), salvarHistorico);
    });

    console.log('📅 Cron de notificações automáticas ativado (8h e 14h).');
}

function aoReconectar(client, getEstado, salvarHistorico) {
    processarNotificacoes(client, getEstado(), salvarHistorico)
        .catch(err => console.error('Erro nas notificações:', err.message));
}

async function verificarPrimeiroEmprestimo(alunoRa) {
    const { data, error } = await supabase
        .from('emprestimos')
        .select('id')
        .eq('aluno_ra', alunoRa)
        .limit(2);

    if (error) return false;
    return !data || data.length <= 1;
}

module.exports = {
    iniciar,
    aoReconectar,
    processarNotificacoes,
    verificarPrimeiroEmprestimo,
    supabase,
    SUPABASE_URL
};
