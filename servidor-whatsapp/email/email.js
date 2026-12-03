const { supabase } = require('../banco');

const SCRIPT_URL = (process.env.EMAIL_SCRIPT_URL || '').trim();
const TOKEN      = (process.env.EMAIL_TOKEN || '').trim();

function emailConfigurado() {
    return Boolean(SCRIPT_URL && TOKEN);
}

function escaparHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatarData(dataStr) {
    const [ano, mes, dia] = String(dataStr).slice(0, 10).split('-');
    return `${dia}/${mes}/${ano}`;
}

async function enviarEmail(para, assunto, texto, html) {
    const resp = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ token: TOKEN, para, assunto, texto, html }),
        redirect: 'follow',
        signal: AbortSignal.timeout(30000)
    });
    const dados = await resp.json().catch(() => null);
    if (!dados?.sucesso) throw new Error(dados?.erro || `resposta inesperada do Apps Script (HTTP ${resp.status})`);
    return dados;
}

const AVISO_AUTOMATICO = 'Este é um e-mail automático, enviado pelo sistema da biblioteca. Por favor, não responda: as respostas não são lidas.';

function montarLayout({ origem, preheader, conteudo, rodapeExtra = '' }) {
    const logo = origem ? `<img src="${escaparHtml(origem)}/img/brasao-192.png" width="56" height="56" alt="" style="display:block;margin:0 auto 10px;border:0">` : '';
    return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f0f2f5">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escaparHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5">
 <tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#1d1d1f">
   <tr><td align="center" style="background:#1a73e8;padding:26px 24px 22px">
     ${logo}
     <div style="font-size:21px;font-weight:bold;color:#ffffff;letter-spacing:.3px">Biblioteca Jorge Amado</div>
     <div style="font-size:13px;color:#d2e3fc;margin-top:4px">Sistema da biblioteca escolar</div>
   </td></tr>
   <tr><td style="padding:28px 28px 8px;font-size:15px;line-height:1.55">
     ${conteudo}
   </td></tr>
   <tr><td style="padding:8px 28px 26px">
     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e0e4e9">
      <tr><td style="padding-top:16px;font-size:12px;line-height:1.5;color:#5f6368">
        <strong style="color:#3c4043">&#9888;&#65039; Não responda este e-mail.</strong><br>
        Esta mensagem foi enviada automaticamente e as respostas não são lidas.${rodapeExtra}
      </td></tr>
     </table>
   </td></tr>
  </table>
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#9aa0a6;margin-top:14px">© Biblioteca Jorge Amado</div>
 </td></tr>
</table>
</body></html>`;
}

const confirmacoesEnviadas = new Set();

async function enviarConfirmacaoEmprestimo(emprestimoId, origem = '') {
    if (!emailConfigurado()) throw new Error('envio de e-mail não configurado no servidor');
    if (confirmacoesEnviadas.has(String(emprestimoId))) throw new Error('confirmação deste empréstimo já foi enviada');

    const { data: emp, error } = await supabase
        .from('emprestimos')
        .select('created_at, data_prevista, alunos(nome_aluno, email_institucional), exemplares(codigo_interno, livros(titulo, autor))')
        .eq('id', emprestimoId)
        .maybeSingle();
    if (error) throw error;
    if (!emp) throw new Error('empréstimo não encontrado');

    const para = emp.alunos?.email_institucional;
    if (!para) throw new Error('aluno sem e-mail cadastrado');

    const nome   = emp.alunos.nome_aluno || 'Aluno(a)';
    const titulo = emp.exemplares?.livros?.titulo || 'Livro';
    const autor  = emp.exemplares?.livros?.autor || '';
    const codigo = emp.exemplares?.codigo_interno || '';

    const dataEmp = new Date(emp.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const dataDev = formatarData(emp.data_prevista);

    const assunto = `📚 Empréstimo confirmado: ${titulo}`;
    const texto =
        `Olá, ${nome}!\n\n` +
        `Seu empréstimo foi registrado na Biblioteca Jorge Amado.\n\n` +
        `Livro: ${titulo}${autor ? ` — ${autor}` : ''}\n` +
        (codigo ? `Exemplar: ${codigo}\n` : '') +
        `Data do empréstimo: ${dataEmp}\n` +
        `Devolver até: ${dataDev}\n\n` +
        `Para consultar a data ou pedir renovação, mande "oi" para o WhatsApp da biblioteca.\n\n` +
        `Boa leitura!\nBiblioteca Jorge Amado\n\n` +
        `---\n${AVISO_AUTOMATICO}`;

    const conteudo = `
     <p style="margin:0 0 6px">Olá, <strong>${escaparHtml(nome)}</strong>!</p>
     <p style="margin:0 0 20px">Seu empréstimo foi registrado com sucesso. Confira os dados abaixo:</p>

     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e6f4ea;border-radius:10px;margin-bottom:18px">
      <tr><td style="padding:12px 16px;font-size:14px;color:#137333;font-weight:bold">&#10003; Empréstimo confirmado</td></tr>
     </table>

     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e0e4e9;border-left:5px solid #1a73e8;border-radius:10px;margin-bottom:18px">
      <tr><td style="padding:16px 18px">
        <div style="font-size:12px;color:#5f6368;text-transform:uppercase;letter-spacing:.6px">Livro</div>
        <div style="font-size:18px;font-weight:bold;color:#1d1d1f;margin-top:4px">${escaparHtml(titulo)}</div>
        ${autor ? `<div style="font-size:14px;color:#5f6368;margin-top:2px">${escaparHtml(autor)}</div>` : ''}
        ${codigo ? `<div style="font-size:12px;color:#5f6368;margin-top:8px">Exemplar: <strong>${escaparHtml(codigo)}</strong></div>` : ''}
      </td></tr>
     </table>

     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:22px">
      <tr>
       <td width="50%" style="padding-right:6px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f2f5;border-radius:10px">
         <tr><td align="center" style="padding:14px 8px">
           <div style="font-size:12px;color:#5f6368">Data do empréstimo</div>
           <div style="font-size:17px;font-weight:bold;margin-top:4px">${dataEmp}</div>
         </td></tr>
        </table>
       </td>
       <td width="50%" style="padding-left:6px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fef7e0;border-radius:10px">
         <tr><td align="center" style="padding:14px 8px">
           <div style="font-size:12px;color:#b06000">Devolver até</div>
           <div style="font-size:17px;font-weight:bold;color:#b06000;margin-top:4px">${dataDev}</div>
         </td></tr>
        </table>
       </td>
      </tr>
     </table>

     <p style="margin:0 0 8px;font-weight:bold">Dicas</p>
     <ul style="margin:0 0 18px;padding-left:20px;color:#3c4043">
      <li style="margin-bottom:6px">Para consultar a data ou pedir <strong>renovação</strong>, mande <strong>oi</strong> para o WhatsApp da biblioteca.</li>
      <li style="margin-bottom:6px">Você vai receber lembretes perto da data de devolução.</li>
      <li>Cuide bem do livro: ele será lido por outros colegas depois de você.</li>
     </ul>

     <p style="margin:0 0 4px">Boa leitura! &#128218;</p>
     <p style="margin:0;color:#5f6368">Equipe da Biblioteca Jorge Amado</p>`;

    const html = montarLayout({
        origem,
        preheader: `Devolva "${titulo}" até ${dataDev}.`,
        conteudo,
        rodapeExtra: '<br>Dúvidas? Fale com a biblioteca pessoalmente ou mande <strong>oi</strong> no WhatsApp da biblioteca.'
    });

    await enviarEmail(para, assunto, texto, html);
    confirmacoesEnviadas.add(String(emprestimoId));
    console.log(`  ✉️ Confirmação de empréstimo por e-mail → ${nome} (${para})`);
    return { para };
}

function faixaStatus(texto, fundo, cor) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${fundo};border-radius:10px;margin-bottom:16px">
      <tr><td style="padding:12px 16px;font-size:14px;color:${cor};font-weight:bold">${texto}</td></tr>
     </table>`;
}

function cartaoLivro(titulo, autor, codigo) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e0e4e9;border-left:5px solid #1a73e8;border-radius:10px;margin-bottom:16px">
      <tr><td style="padding:16px 18px">
        <div style="font-size:12px;color:#5f6368;text-transform:uppercase;letter-spacing:.6px">Livro</div>
        <div style="font-size:18px;font-weight:bold;color:#1d1d1f;margin-top:4px">${escaparHtml(titulo)}</div>
        ${autor ? `<div style="font-size:14px;color:#5f6368;margin-top:2px">${escaparHtml(autor)}</div>` : ''}
        ${codigo ? `<div style="font-size:12px;color:#5f6368;margin-top:8px">Exemplar: <strong>${escaparHtml(codigo)}</strong></div>` : ''}
      </td></tr>
     </table>`;
}

function cartaoData(rotulo, data, fundo, cor) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${fundo};border-radius:10px;margin-bottom:22px">
      <tr><td align="center" style="padding:14px 8px">
        <div style="font-size:12px;color:${cor}">${rotulo}</div>
        <div style="font-size:17px;font-weight:bold;color:${cor};margin-top:4px">${data}</div>
      </td></tr>
     </table>`;
}

const ASSINATURA = '<p style="margin:0;color:#5f6368">Equipe da Biblioteca Jorge Amado</p>';

function dadosDoEmprestimo(emp) {
    const para = emp?.alunos?.email_institucional;
    if (!para) throw new Error('aluno sem e-mail cadastrado');
    return {
        para,
        nome:   emp.alunos.nome_aluno || 'Aluno(a)',
        titulo: emp.exemplares?.livros?.titulo || 'Livro',
        autor:  emp.exemplares?.livros?.autor || '',
        codigo: emp.exemplares?.codigo_interno || ''
    };
}

const CAMPOS_EMPRESTIMO = 'alunos(nome_aluno, email_institucional), exemplares(codigo_interno, livros(titulo, autor))';

async function enviarConfirmacaoDevolucao(emprestimoId, origem = '') {
    if (!emailConfigurado()) throw new Error('envio de e-mail não configurado no servidor');
    const chave = `devolucao:${emprestimoId}`;
    if (confirmacoesEnviadas.has(chave)) throw new Error('confirmação desta devolução já foi enviada');

    const { data: emp, error } = await supabase
        .from('emprestimos')
        .select(`status, ${CAMPOS_EMPRESTIMO}`)
        .eq('id', emprestimoId)
        .maybeSingle();
    if (error) throw error;
    if (!emp) throw new Error('empréstimo não encontrado');
    if (emp.status !== 'Devolvido') throw new Error('empréstimo ainda não foi devolvido');

    const { para, nome, titulo, autor, codigo } = dadosDoEmprestimo(emp);
    const dataDev = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    const assunto = `✅ Devolução confirmada: ${titulo}`;
    const texto =
        `Olá, ${nome}!\n\n` +
        `A devolução do seu livro foi confirmada na Biblioteca Jorge Amado.\n\n` +
        `Livro: ${titulo}${autor ? ` — ${autor}` : ''}\n` +
        (codigo ? `Exemplar: ${codigo}\n` : '') +
        `Data da devolução: ${dataDev}\n\n` +
        `Obrigado! Esperamos você em breve.\nBiblioteca Jorge Amado\n\n` +
        `---\n${AVISO_AUTOMATICO}`;

    const html = montarLayout({
        origem,
        preheader: `A devolução de "${titulo}" foi confirmada.`,
        conteudo: `
     <p style="margin:0 0 6px">Olá, <strong>${escaparHtml(nome)}</strong>!</p>
     <p style="margin:0 0 20px">A devolução do seu livro foi registrada. Confira os dados abaixo:</p>
     ${faixaStatus('&#10003; Devolução confirmada', '#e6f4ea', '#137333')}
     ${cartaoLivro(titulo, autor, codigo)}
     ${cartaoData('Data da devolução', dataDev, '#f0f2f5', '#3c4043')}
     <p style="margin:0 0 4px">Obrigado! Esperamos você em breve. &#128218;</p>
     ${ASSINATURA}`
    });

    await enviarEmail(para, assunto, texto, html);
    confirmacoesEnviadas.add(chave);
    console.log(`  ✉️ Confirmação de devolução por e-mail → ${nome} (${para})`);
    return { para };
}

async function enviarRespostaRenovacao(renovacaoId, origem = '') {
    if (!emailConfigurado()) throw new Error('envio de e-mail não configurado no servidor');
    const chave = `renovacao:${renovacaoId}`;
    if (confirmacoesEnviadas.has(chave)) throw new Error('resposta desta renovação já foi enviada');

    const { data: renovacao, error } = await supabase
        .from('renovacoes')
        .select(`status, data_prevista_atual, nova_data_prevista, emprestimos(${CAMPOS_EMPRESTIMO})`)
        .eq('id', renovacaoId)
        .maybeSingle();
    if (error) throw error;
    if (!renovacao) throw new Error('renovação não encontrada');
    if (!['Aprovada', 'Recusada'].includes(renovacao.status)) throw new Error('renovação ainda não foi respondida');

    const aprovada = renovacao.status === 'Aprovada';
    const { para, nome, titulo, autor, codigo } = dadosDoEmprestimo(renovacao.emprestimos);
    const dataDev = formatarData(aprovada ? renovacao.nova_data_prevista : renovacao.data_prevista_atual);

    const assunto = aprovada ? `🔁 Renovação aprovada: ${titulo}` : `📚 Renovação não aprovada: ${titulo}`;
    const frase = aprovada
        ? 'Seu pedido de renovação foi aprovado.'
        : 'Seu pedido de renovação não foi aprovado. A data de devolução continua a mesma.';
    const texto =
        `Olá, ${nome}!\n\n${frase}\n\n` +
        `Livro: ${titulo}${autor ? ` — ${autor}` : ''}\n` +
        (codigo ? `Exemplar: ${codigo}\n` : '') +
        `${aprovada ? 'Nova data de devolução' : 'Devolver até'}: ${dataDev}\n\n` +
        (aprovada ? 'Boa leitura!' : 'Em caso de dúvida, procure a biblioteca.') +
        `\nBiblioteca Jorge Amado\n\n---\n${AVISO_AUTOMATICO}`;

    const html = montarLayout({
        origem,
        preheader: `${frase} Devolver até ${dataDev}.`,
        conteudo: `
     <p style="margin:0 0 6px">Olá, <strong>${escaparHtml(nome)}</strong>!</p>
     <p style="margin:0 0 20px">${escaparHtml(frase)}</p>
     ${aprovada
        ? faixaStatus('&#10003; Renovação aprovada', '#e6f4ea', '#137333')
        : faixaStatus('Renovação não aprovada', '#fce8e6', '#c5221f')}
     ${cartaoLivro(titulo, autor, codigo)}
     ${cartaoData(aprovada ? 'Nova data de devolução' : 'Devolver até', dataDev, '#fef7e0', '#b06000')}
     <p style="margin:0 0 4px">${aprovada ? 'Boa leitura! &#128218;' : 'Em caso de dúvida, procure a biblioteca.'}</p>
     ${ASSINATURA}`
    });

    await enviarEmail(para, assunto, texto, html);
    confirmacoesEnviadas.add(chave);
    console.log(`  ✉️ Resposta de renovação (${renovacao.status}) por e-mail → ${nome} (${para})`);
    return { para };
}

const TEXTOS_LINK = {
    convite: {
        assunto: 'Convite para o sistema — Biblioteca Jorge Amado',
        intro:   'Você foi cadastrado(a) no sistema da Biblioteca Jorge Amado. Para ativar seu acesso, confirme seu e-mail e crie sua senha.',
        botao:   'Criar minha senha'
    },
    redefinicao: {
        assunto: 'Redefinição de senha — Biblioteca Jorge Amado',
        intro:   'Recebemos um pedido para redefinir a senha da sua conta no sistema da Biblioteca Jorge Amado. Confirme seu e-mail e crie uma nova senha.',
        botao:   'Redefinir minha senha'
    }
};

async function enviarLinkRedefinicao(token, origem) {
    if (!emailConfigurado()) throw new Error('envio de e-mail não configurado no servidor');

    const { data: reset, error } = await supabase.rpc('dados_link_redefinicao', { p_link: token });
    if (error) throw error;
    if (!reset) throw new Error('link inválido ou expirado');

    const t = TEXTOS_LINK[reset.tipo] || TEXTOS_LINK.redefinicao;
    const nome = reset.nome || 'Usuário(a)';
    const link = `${origem}/Fronted%20sistema/login/confirmar-email.html?token=${encodeURIComponent(token)}`;
    const validade = new Date(reset.expires_at).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });

    const texto =
        `Olá, ${nome}!\n\n${t.intro}\n\n` +
        `Acesse o link abaixo:\n${link}\n\n` +
        `O link vale até ${validade} e só pode ser usado uma vez.\n` +
        `Se você não esperava este e-mail, ignore-o.\n\nBiblioteca Jorge Amado\n\n---\n${AVISO_AUTOMATICO}`;
    const html = montarLayout({
        origem,
        preheader: t.intro,
        conteudo: `
     <p style="margin:0 0 6px">Olá, <strong>${escaparHtml(nome)}</strong>!</p>
     <p style="margin:0">${escaparHtml(t.intro)}</p>
     <p style="text-align:center;margin:28px 0">
       <a href="${escaparHtml(link)}" style="display:inline-block;background:#1a73e8;color:#ffffff;padding:13px 28px;border-radius:8px;text-decoration:none;font-weight:bold">${t.botao}</a>
     </p>
     <p style="font-size:13px;color:#5f6368;margin:0 0 8px">O link vale até <strong>${validade}</strong> e só pode ser usado uma vez.
        Se você não esperava este e-mail, ignore-o.</p>`
    });

    await enviarEmail(reset.email, t.assunto, texto, html);
    console.log(`  ✉️ Link (${reset.tipo || 'redefinicao'}) por e-mail → ${nome} (${reset.email})`);
    return { para: reset.email };
}

module.exports = {
    emailConfigurado,
    enviarConfirmacaoEmprestimo,
    enviarConfirmacaoDevolucao,
    enviarRespostaRenovacao,
    enviarLinkRedefinicao
};
