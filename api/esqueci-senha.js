const { clienteCom } = require('../servidor-whatsapp/banco');
const email = require('../servidor-whatsapp/email/email');
const { origem } = require('./_comum');

const pedidosPorIp = new Map();

module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ sucesso: false, erro: 'Use POST.' });
    const emailDigitado = String(req.body?.email || '').trim();
    const respostaPadrao = { sucesso: true, mensagem: 'Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.' };
    if (!emailDigitado.includes('@')) return res.status(400).json({ sucesso: false, erro: 'Informe um e-mail válido.' });

    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'desconhecido';
    const agora = Date.now();
    const recentes = (pedidosPorIp.get(ip) || []).filter(t => agora - t < 15 * 60 * 1000);
    if (recentes.length >= 5) return res.status(429).json({ sucesso: false, erro: 'Muitos pedidos. Tente de novo em alguns minutos.' });
    pedidosPorIp.set(ip, [...recentes, agora]);

    if (!process.env.SUPABASE_SERVICE_KEY || !email.emailConfigurado()) {
        console.error('Esqueci a senha: falta SUPABASE_SERVICE_KEY ou a configuração de e-mail');
        return res.status(503).json({ sucesso: false, erro: 'Recuperação de senha indisponível. Procure o administrador do sistema.' });
    }
    try {
        const servico = clienteCom(process.env.SUPABASE_SERVICE_KEY.trim());
        const { data: token, error } = await servico.rpc('criar_link_esqueci_senha', { p_email: emailDigitado });
        if (error) throw error;
        if (token) await email.enviarLinkRedefinicao(token, origem(req));
    } catch (err) {
        console.error('Erro no "Esqueci a senha":', err.message);
    }
    res.json(respostaPadrao);
};
