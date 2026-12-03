function origem(req) {
    const protocolo = req.headers['x-forwarded-proto'] || 'https';
    return `${protocolo}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

function rotaEmail(campo, enviar) {
    return async (req, res) => {
        if (req.method !== 'POST') return res.status(405).json({ sucesso: false, erro: 'Use POST.' });
        const id = req.body?.[campo];
        if (!id) return res.status(400).json({ sucesso: false, erro: `Campo ${campo} é obrigatório.` });
        try {
            const { para } = await enviar(id, origem(req));
            res.json({ sucesso: true, para });
        } catch (err) {
            console.error('Erro ao enviar e-mail:', err.message);
            res.status(500).json({ sucesso: false, erro: err.message });
        }
    };
}

module.exports = { origem, rotaEmail };
