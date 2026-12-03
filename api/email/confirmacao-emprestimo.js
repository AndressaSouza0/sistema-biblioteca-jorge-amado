const { rotaEmail } = require('../_comum');
const email = require('../../servidor-whatsapp/email/email');
module.exports = rotaEmail('emprestimoId', email.enviarConfirmacaoEmprestimo);
