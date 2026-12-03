const LIMITE_BUSCA = 20000;
const LIMITE_ENVIO = 30000;

function comLimite(promessa, ms, etapa) {
    let timer;
    const limite = new Promise((_, rejeitar) => {
        timer = setTimeout(() => rejeitar(new Error(`tempo esgotado em "${etapa}" (${ms / 1000}s)`)), ms);
    });
    return Promise.race([promessa, limite]).finally(() => clearTimeout(timer));
}

async function enviarTexto(client, numero, texto) {
    const inicio = Date.now();
    const ms = () => `${Date.now() - inicio}ms`;

    const wid = await comLimite(client.getNumberId(numero), LIMITE_BUSCA, 'buscar contato');
    if (!wid) throw new Error(`o número ${numero} não tem WhatsApp`);
    console.log(`  📨 ${numero}: contato ${wid._serialized} (${ms()})`);

    const enviada = await comLimite(
        client.sendMessage(wid._serialized, texto, { sendSeen: false }),
        LIMITE_ENVIO, 'enviar mensagem'
    );
    console.log(`  📨 ${numero}: enviada ${enviada?.id?._serialized || '(sem id)'} (${ms()})`);
    return enviada;
}

module.exports = { enviarTexto };
