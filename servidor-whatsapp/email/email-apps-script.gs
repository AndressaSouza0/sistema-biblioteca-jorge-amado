const TOKEN = 'TROQUE-POR-UMA-SENHA-LONGA';
const NOME_REMETENTE = 'Biblioteca Jorge Amado';

function doPost(e) {
  try {
    const dados = JSON.parse(e.postData.contents);
    if (dados.token !== TOKEN) return resposta({ sucesso: false, erro: 'token inválido' });
    if (!dados.para || !dados.assunto) return resposta({ sucesso: false, erro: 'faltam campos' });

    MailApp.sendEmail({
      to: dados.para,
      subject: dados.assunto,
      body: dados.texto || '',
      htmlBody: dados.html || undefined,
      name: NOME_REMETENTE
    });
    return resposta({ sucesso: true, restantesHoje: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return resposta({ sucesso: false, erro: String(err) });
  }
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function testarEnvio() {
  MailApp.sendEmail(Session.getActiveUser().getEmail(),
    'Teste — Biblioteca Jorge Amado', 'Se chegou, o envio de e-mail está funcionando.');
}
