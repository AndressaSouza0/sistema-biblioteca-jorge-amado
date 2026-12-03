process.on('unhandledRejection', (err) => {
    console.error('⚠️ Erro não tratado (promise):', err.message || err);
});
process.on('uncaughtException', (err) => {
    console.error('⚠️ Erro não tratado (exception):', err.message || err);
});

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');
const qrcodeLib      = require('qrcode');
const express        = require('express');
const cors           = require('cors');
const fs             = require('fs');
const path           = require('path');
const notificacoes   = require('./whatsapp/notificacoes');
const renovacoes     = require('./whatsapp/renovacoes');
const { enviarTexto } = require('./whatsapp/envio');
const email          = require('./email/email');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => res.redirect('/Fronted%20sistema/login/login.html'));
app.get('/favicon.ico', (req, res) => res.redirect('/img/favicon.ico'));
app.use(express.static(path.join(__dirname, '..')));

let estado     = 'desconectado';
let qrAtual    = null;

const DATA_DIR = process.env.DATA_DIR;

const HISTORICO_FILE = path.join(DATA_DIR || path.join(__dirname, 'dados'), 'historico.json');
fs.mkdirSync(path.dirname(HISTORICO_FILE), { recursive: true });
let historicoEnvios = [];

try {
    if (fs.existsSync(HISTORICO_FILE)) {
        historicoEnvios = JSON.parse(fs.readFileSync(HISTORICO_FILE, 'utf8'));
    }
} catch { historicoEnvios = []; }

function salvarEntradaHistorico(entry) {
    historicoEnvios.unshift(entry);
    if (historicoEnvios.length > 500) historicoEnvios.splice(500);
    try { fs.writeFileSync(HISTORICO_FILE, JSON.stringify(historicoEnvios), 'utf8'); } catch {}
}

function limparCacheChrome() {
    if (!DATA_DIR) return;
    const profileDir = path.join(DATA_DIR, '.wwebjs_auth', 'session', 'Default');

    const profileDirs = [
        'Cache', 'Code Cache', 'GPUCache', 'Service Worker',
        'Application Cache', 'Thumbnails', 'Network',
        'Storage', 'Sessions', 'CacheStorage',
        'DawnGraphiteCache', 'DawnWebGPUCache',
    ];
    for (const d of profileDirs) {
        const p = path.join(profileDir, d);
        try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
    }

    const sessionDir = path.join(DATA_DIR, '.wwebjs_auth', 'session');
    const componentDirs = [
        'OptimizationGuideModelsManifest', 'ZxcvbnData', 'hyphen-data',
        'PKIMetadata', 'MEIPreload', 'SSLErrorAssistant', 'FirstPartySetsPreloaded',
        'PrivacySandboxAttestationsPreloaded', 'component_crx_cache',
        'GrShaderCache', 'ShaderCache', 'GraphiteDawnCache',
    ];
    for (const d of componentDirs) {
        const p = path.join(sessionDir, d);
        try { fs.rmSync(p, { recursive: true, force: true }); } catch {}
    }
    console.log('🧹 Cache do Chromium limpo no volume.');
}
limparCacheChrome();

const client = new Client({
    authStrategy: new LocalAuth(DATA_DIR ? { dataPath: path.join(DATA_DIR, '.wwebjs_auth') } : {}),

    authTimeoutMs: 600000,
    qrMaxRetries: 5,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    puppeteer: {
        headless: true,
        timeout: 120000,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH
            || (process.platform === 'win32'
                ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
                : '/usr/bin/chromium'),
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--disable-gpu',
            '--disable-blink-features=AutomationControlled',
            '--disable-software-rasterizer',
            '--disable-extensions',
            '--disable-background-networking',
            '--disable-default-apps',
            '--disable-sync',
            '--mute-audio',
            '--disable-features=Translate,MediaRouter'
        ]
    }
});

client.on('qr', async (qr) => {
    estado  = 'aguardando_qr';
    qrAtual = await qrcodeLib.toDataURL(qr);
    qrcodeTerminal.generate(qr, { small: true });
    console.log('📱 QR Code gerado — escaneie pelo WhatsApp.');
});

client.on('ready', () => {
    estado  = 'conectado';
    qrAtual = null;
    console.log(`✅ WhatsApp conectado! (${client.info?.wid?.user || 'número desconhecido'})`);
    vigiarPagina();
    notificacoes.aoReconectar(client, () => estado, salvarEntradaHistorico);
});

const ESPERAS_REINICIO = [30, 120, 300, 600];
let crashesSeguidos = 0;
let reiniciando = false;
let paginaVigiada = null;

async function diagnosticarPagina() {
    try {
        const p = client.pupPage;
        if (!p) return console.log('🔎 Diagnóstico: página não foi criada');
        const info = await Promise.race([
            p.evaluate(() => ({
                url: location.href,
                ua: navigator.userAgent,
                debug: window.Debug?.VERSION || null,
                texto: (document.body?.innerText || '').slice(0, 300).replace(/\s+/g, ' ')
            })),
            new Promise((_, rej) => setTimeout(() => rej(new Error('página não respondeu')), 10000))
        ]);
        console.log('🔎 Diagnóstico:', JSON.stringify(info));
        console.log('🔎 Navegador:', await client.pupBrowser?.version());
    } catch (err) {
        console.log('🔎 Diagnóstico falhou:', err.message);
    }
    const mem = process.memoryUsage();
    console.log(`🔎 Memória do Node: ${Math.round(mem.rss / 1048576)} MB`);
}

async function reiniciarWhatsApp(motivo) {
    if (reiniciando) return;
    reiniciando = true;
    estado = 'desconectado';
    const espera = ESPERAS_REINICIO[Math.min(crashesSeguidos, ESPERAS_REINICIO.length - 1)];
    crashesSeguidos++;
    console.error(`💥 Página do WhatsApp travou (${motivo}). Reiniciando o WhatsApp em ${espera}s...`);
    try {
        await Promise.race([client.destroy(), new Promise(r => setTimeout(r, 15000))]);
    } catch {}
    try { client.pupBrowser?.process()?.kill('SIGKILL'); } catch {}
    setTimeout(async () => {
        reiniciando = false;
        iniciarCliente();
    }, espera * 1000);
}

function vigiarPagina() {
    if (paginaVigiada !== client.pupPage) {
        paginaVigiada = client.pupPage;
        paginaVigiada.on('error', err => reiniciarWhatsApp(`crash: ${err.message}`));
    }

    const pagina = client.pupPage;
    setTimeout(() => { if (client.pupPage === pagina && estado === 'conectado') crashesSeguidos = 0; }, 600000);
}

let falhasVigia = 0;
setInterval(async () => {
    if (estado !== 'conectado' || reiniciando || !client.pupPage) return;
    try {
        await Promise.race([
            client.pupPage.evaluate(() => 1),
            new Promise((_, rej) => setTimeout(() => rej(new Error('sem resposta')), 15000))
        ]);
        falhasVigia = 0;
    } catch (err) {
        falhasVigia++;
        console.warn(`⚠️ Página do WhatsApp não respondeu (${falhasVigia}/2): ${err.message}`);
        if (falhasVigia >= 2) { falhasVigia = 0; reiniciarWhatsApp(err.message); }
    }
}, 60000);

client.on('authenticated', () => console.log('🔐 QR Code aceito — carregando conversas...'));
client.on('auth_failure', msg => console.error('⚠️ Falha na autenticação do WhatsApp:', msg));
client.on('loading_screen', (pct) => console.log(`⏳ Carregando WhatsApp: ${pct}%`));

client.on('disconnected', async (reason) => {
    estado  = 'desconectado';
    qrAtual = null;
    console.log('❌ WhatsApp desconectado:', reason);

    if (reason === 'LOGOUT') {
        console.log('📱 Aguardando novo QR Code — escaneie pela tela WhatsApp do sistema.');
        return;
    }
    if (reiniciando) return;
    reiniciando = true;
    console.log('🔄 Reiniciando em 10 segundos para gerar novo QR Code...');

    setTimeout(async () => {
        reiniciando = false;
        try {
            await client.destroy();
        } catch {}
        iniciarCliente();
    }, 10000);
});

client.on('message', msg => {
    renovacoes.tratarMensagem(client, msg).catch(err =>
        console.error('Erro no atendimento:', err.message));
});

app.get('/api/status', (req, res) => {
    res.json({
        conectado: estado === 'conectado',
        estado,
        mensagem: estado === 'conectado' ? 'WhatsApp conectado' : 'Aguardando conexão'
    });
});

app.get('/api/qrcode', (req, res) => {
    if (!qrAtual) {
        return res.json({ sucesso: false, erro: 'QR Code não disponível. Aguarde ou reinicie o servidor.' });
    }
    res.json({ sucesso: true, qrCode: qrAtual });
});

app.post('/api/send-message', async (req, res) => {
    const { number, text, meta = {} } = req.body;
    if (!number || !text) {
        return res.status(400).json({ sucesso: false, erro: 'Campos number e text são obrigatórios.' });
    }
    if (estado !== 'conectado') {
        return res.status(503).json({ sucesso: false, erro: 'WhatsApp não está conectado.' });
    }
    try {
        await enviarTexto(client, String(number).replace(/\D/g, ''), text);
        salvarEntradaHistorico({
            nomeAluno: meta.nomeAluno || 'N/A',
            numero: number,
            tipo: meta.tipo || 'automatica',
            status: 'enviado',
            data: new Date().toISOString()
        });
        res.json({ sucesso: true });
    } catch (err) {
        console.error('Erro ao enviar:', err.message);
        salvarEntradaHistorico({
            nomeAluno: meta.nomeAluno || 'N/A',
            numero: number,
            tipo: meta.tipo || 'automatica',
            status: 'erro',
            data: new Date().toISOString()
        });
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.post('/enviar-notificacao', async (req, res) => {
    const { telefone, mensagem, nomeAluno, tipo } = req.body;
    if (!telefone || !mensagem) {
        return res.status(400).json({ sucesso: false, erro: 'Campos telefone e mensagem são obrigatórios.' });
    }
    if (estado !== 'conectado') {
        return res.status(503).json({ sucesso: false, erro: 'WhatsApp não está conectado.' });
    }
    try {
        const digitos = String(telefone).replace(/\D/g, '');
        const numero  = digitos.length <= 11 ? `55${digitos}` : digitos;
        await enviarTexto(client, numero, mensagem);
        salvarEntradaHistorico({
            nomeAluno: nomeAluno || 'N/A',
            numero: telefone,
            tipo: tipo || 'personalizada',
            status: 'enviado',
            data: new Date().toISOString()
        });
        res.json({ sucesso: true });
    } catch (err) {
        console.error('Erro ao enviar notificação:', err.message);
        salvarEntradaHistorico({
            nomeAluno: nomeAluno || 'N/A',
            numero: telefone,
            tipo: tipo || 'personalizada',
            status: 'erro',
            data: new Date().toISOString()
        });
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.post('/api/email/confirmacao-emprestimo', async (req, res) => {
    const { emprestimoId } = req.body;
    if (!emprestimoId) {
        return res.status(400).json({ sucesso: false, erro: 'Campo emprestimoId é obrigatório.' });
    }
    try {
        const protocolo = req.get('x-forwarded-proto') || req.protocol;
        const { para } = await email.enviarConfirmacaoEmprestimo(emprestimoId, `${protocolo}://${req.get('host')}`);
        res.json({ sucesso: true, para });
    } catch (err) {
        console.error('Erro ao enviar e-mail:', err.message);
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

function rotaEmail(campo, enviar) {
    return async (req, res) => {
        const id = req.body?.[campo];
        if (!id) return res.status(400).json({ sucesso: false, erro: `Campo ${campo} é obrigatório.` });
        try {
            const protocolo = req.get('x-forwarded-proto') || req.protocol;
            const { para } = await enviar(id, `${protocolo}://${req.get('host')}`);
            res.json({ sucesso: true, para });
        } catch (err) {
            console.error('Erro ao enviar e-mail:', err.message);
            res.status(500).json({ sucesso: false, erro: err.message });
        }
    };
}
app.post('/api/email/confirmacao-devolucao', rotaEmail('emprestimoId', email.enviarConfirmacaoDevolucao));
app.post('/api/email/resposta-renovacao', rotaEmail('renovacaoId', email.enviarRespostaRenovacao));

app.post('/api/email/redefinir-senha', async (req, res) => {
    const { token } = req.body;
    if (!token) {
        return res.status(400).json({ sucesso: false, erro: 'Campo token é obrigatório.' });
    }
    try {

        const protocolo = req.get('x-forwarded-proto') || req.protocol;
        const { para } = await email.enviarLinkRedefinicao(token, `${protocolo}://${req.get('host')}`);
        res.json({ sucesso: true, para });
    } catch (err) {
        console.error('Erro ao enviar e-mail de redefinição:', err.message);
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

const pedidosSenhaPorIp = new Map();
app.post('/api/esqueci-senha', async (req, res) => {
    const emailDigitado = String(req.body?.email || '').trim();
    const respostaPadrao = { sucesso: true, mensagem: 'Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.' };
    if (!emailDigitado.includes('@')) return res.status(400).json({ sucesso: false, erro: 'Informe um e-mail válido.' });

    const ip = req.get('x-forwarded-for')?.split(',')[0].trim() || req.ip;
    const agora = Date.now();
    const recentes = (pedidosSenhaPorIp.get(ip) || []).filter(t => agora - t < 15 * 60 * 1000);
    if (recentes.length >= 5) return res.status(429).json({ sucesso: false, erro: 'Muitos pedidos. Tente de novo em alguns minutos.' });
    pedidosSenhaPorIp.set(ip, [...recentes, agora]);

    if (!process.env.SUPABASE_SERVICE_KEY || !email.emailConfigurado()) {
        console.error('Esqueci a senha: falta SUPABASE_SERVICE_KEY ou a configuração de e-mail');
        return res.status(503).json({ sucesso: false, erro: 'Recuperação de senha indisponível. Procure o administrador do sistema.' });
    }
    try {
        const servico = createClient(notificacoes.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
        const { data: token, error } = await servico.rpc('criar_link_esqueci_senha', { p_email: emailDigitado });
        if (error) throw error;
        if (token) {
            const protocolo = req.get('x-forwarded-proto') || req.protocol;
            await email.enviarLinkRedefinicao(token, `${protocolo}://${req.get('host')}`);
        }
    } catch (err) {
        console.error('Erro no "Esqueci a senha":', err.message);
    }
    res.json(respostaPadrao);
});

app.post('/api/whatsapp/resetar-sessao', async (req, res) => {
    console.log('🗑️ Resetando sessão do WhatsApp...');
    try {
        try { await Promise.race([client.destroy(), new Promise(r => setTimeout(r, 10000))]); } catch {}
        try { client.pupBrowser?.process()?.kill('SIGKILL'); } catch {}
        if (DATA_DIR) {
            const sessionDefault = path.join(DATA_DIR, '.wwebjs_auth', 'session', 'Default');
            try { fs.rmSync(sessionDefault, { recursive: true, force: true }); } catch {}
            const sessionRoot = path.join(DATA_DIR, '.wwebjs_auth', 'session');
            for (const d of ['SingletonLock', 'SingletonCookie', 'SingletonSocket', '.com.google.Chrome.XXXXXX']) {
                try { fs.rmSync(path.join(sessionRoot, d), { force: true }); } catch {}
            }
            console.log('🗑️ Dados de sessão apagados do volume.');
        }
        estado = 'desconectado';
        qrAtual = null;
        reiniciando = false;
        setTimeout(() => {
            iniciarCliente();
        }, 3000);
        res.json({ sucesso: true, mensagem: 'Sessão apagada. Aguarde o QR Code aparecer.' });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.get('/api/historico', (req, res) => {
    res.json(historicoEnvios);
});

app.get('/api/primeiro-emprestimo/:ra', async (req, res) => {
    const primeiro = await notificacoes.verificarPrimeiroEmprestimo(req.params.ra);
    res.json({ primeiro });
});

app.post('/api/notificacoes/executar', async (req, res) => {
    if (estado !== 'conectado') {
        return res.status(503).json({ sucesso: false, erro: 'WhatsApp não está conectado.' });
    }
    await notificacoes.processarNotificacoes(client, estado, salvarEntradaHistorico);
    res.json({ sucesso: true, mensagem: 'Verificação de notificações executada.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
    console.log(`📂 Acesse: http://localhost:${PORT}/Fronted%20sistema/chatbot/chatbot.html`);
    console.log('   Aguardando WhatsApp conectar...\n');
    notificacoes.iniciar(client, () => estado, salvarEntradaHistorico);
});

const PERFIL_CHROMIUM = path.join(DATA_DIR || process.cwd(), '.wwebjs_auth', 'session');
function removerTravasChromium() {
    for (const trava of ['SingletonLock', 'SingletonCookie', 'SingletonSocket']) {
        try { fs.rmSync(path.join(PERFIL_CHROMIUM, trava), { force: true }); } catch {}
    }
}

function iniciarCliente() {
    removerTravasChromium();
    refLoginAtual = null;
    saiuDoLoginEm = null;
    return client.initialize().catch(async err => {
        const msg = String(err?.message || err);

        if (estado === 'conectado' || /abort/i.test(msg)) return;
        console.error('⚠️ Falha ao inicializar WhatsApp:', msg);
        await diagnosticarPagina();
        reiniciarWhatsApp(`falha ao iniciar: ${msg}`);
    });
}

let refLoginAtual = null;
let saiuDoLoginEm = null;
setInterval(async () => {
    if (estado === 'conectado' || reiniciando || !client.pupPage) return;
    try {
        const info = await Promise.race([
            client.pupPage.evaluate(() => ({
                login: location.pathname.startsWith('/login'),
                ref: document.querySelector('[data-ref]')?.getAttribute('data-ref') || null
            })),
            new Promise((_, rej) => setTimeout(() => rej(new Error('sem resposta')), 5000))
        ]);
        if (info.login) {
            saiuDoLoginEm = null;
            if (info.ref && info.ref !== refLoginAtual) {
                refLoginAtual = info.ref;
                estado = 'aguardando_qr';
                qrAtual = await qrcodeLib.toDataURL(info.ref);
                console.log('📱 QR Code gerado — escaneie pela tela WhatsApp do sistema.');
            }
        } else if (refLoginAtual) {

            saiuDoLoginEm ??= Date.now();
            if (Date.now() - saiuDoLoginEm > 90000) {
                refLoginAtual = null;
                saiuDoLoginEm = null;
                reiniciarWhatsApp('login feito, mas o WhatsApp não ficou pronto');
            }
        }
    } catch {}
}, 3000);

iniciarCliente();
