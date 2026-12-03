const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const DIAS_EMPRESTIMO   = 30;
const DIAS_AVISO        = 23;
const DIAS_AVISO_ATRASO = 44;
const MAX_EMPRESTIMOS   = 3;

const TIMEOUT_TOTAL = 60;
const TIMEOUT_AVISO = 15;

const SENHA_SAIDA   = '0000';
const TIMEOUT_SENHA = 20;

let alunoAtual   = null;
let exemplarAtual = null;
let telaAtual    = 'ra';

let _timerTimeout   = null;
let _timerCountdown = null;
let _timerSucesso   = null;

function _atualizarRelogio() {
    const el = document.getElementById('totemRelogio');
    const agora = new Date();
    if (el) el.textContent = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const data = document.getElementById('totemData');
    if (data) {
        const txt = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
        data.textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
    }
}

function mostrarAlerta(id, msg, tipo = 'erro') {
    const el = document.getElementById(id);
    if (!el) return;
    const icone = tipo === 'aviso' ? 'exclamation-triangle-fill'
                : tipo === 'info'  ? 'info-circle-fill'
                :                    'exclamation-circle-fill';
    el.innerHTML = `<i class="bi bi-${icone}"></i> ${msg}`;
    el.className = `totem-alerta ${tipo} visivel`;
}

function limparAlerta(id) {
    const el = document.getElementById(id);
    if (el) { el.className = 'totem-alerta'; el.innerHTML = ''; }
}

function setEtapa(n) {
    [1, 2, 3].forEach(i => {
        const el = document.getElementById(`etapa${i}`);
        el.classList.remove('ativa', 'concluida');
        if (i < n)  el.classList.add('concluida');
        if (i === n) el.classList.add('ativa');
    });
}

function irParaTela(id) {
    document.querySelectorAll('.totem-tela').forEach(t => t.classList.remove('ativa'));
    document.getElementById(`tela-${id}`).classList.add('ativa');
    telaAtual = id;

    if (id === 'ra') abrirTeclado('inputRA');
    else             fecharTeclado();

    if (id === 'ra')  setTimeout(() => document.getElementById('inputRA')?.focus(),  80);
    if (id === 'tag') setTimeout(() => document.getElementById('inputTag')?.focus(), 80);

    if (id === 'ra' || id === 'sucesso') _pararTimeout();
    else _iniciarTimeout();
}

async function buscarAluno() {

    const digitado = document.getElementById('inputRA').value.replace(/[^0-9a-z]/gi, '');
    const base     = digitado.replace(/sp$/i, '');
    const btn = document.getElementById('btnBuscarAluno');
    limparAlerta('erroRA');

    if (!base) {
        mostrarAlerta('erroRA', 'Informe o seu RA para continuar.');
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Buscando…';

    try {
        const { data: aluno, error } = await supabaseClient
            .from('alunos')
            .select('nome_aluno, ra, serie, turma, ensino, status, telefone')

            .or(`ra.ilike.${base}sp,ra.ilike.${base}`)
            .limit(1)
            .maybeSingle();

        if (error) throw error;

        if (!aluno) {
            mostrarAlerta('erroRA', 'RA não encontrado. Verifique o número ou procure um funcionário.');
            return;
        }

        if (aluno.status === 'Bloqueado') {
            mostrarAlerta('erroRA', 'Sua matrícula está bloqueada. Procure a biblioteca para regularizar.');
            return;
        }

        const { data: empAtivos } = await supabaseClient
            .from('emprestimos')
            .select('id')
            .eq('aluno_ra', aluno.ra)
            .eq('status', 'Ativo');

        const qtd = (empAtivos || []).length;

        if (qtd >= MAX_EMPRESTIMOS) {
            mostrarAlerta('erroRA',
                `Você já tem ${qtd} empréstimo(s) ativo(s) — limite máximo. Devolva um livro para continuar.`,
                'aviso');
            return;
        }

        alunoAtual = { ...aluno, emprestimosAtivos: qtd };

        document.getElementById('confAluno-nome').textContent = aluno.nome_aluno;
        document.getElementById('confAluno-ra').textContent   = aluno.ra;

        const turmaTexto = [aluno.serie, aluno.turma, aluno.ensino].filter(Boolean).join(' · ');
        const linhaTurma = document.getElementById('confAluno-turma-linha');
        if (turmaTexto) {
            document.getElementById('confAluno-turma').textContent = turmaTexto;
            linhaTurma.style.display = '';
        } else {
            linhaTurma.style.display = 'none';
        }

        document.getElementById('confAluno-emp').textContent =
            qtd === 0 ? 'Nenhum' : `${qtd} empréstimo${qtd !== 1 ? 's' : ''}`;

        irParaTela('confirmar-aluno');

    } catch (err) {
        console.error('buscarAluno:', err);
        mostrarAlerta('erroRA', 'Erro de conexão. Tente novamente.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-arrow-right-circle-fill"></i> Continuar';
    }
}

function confirmarAluno() {

    document.getElementById('totemAlunoNome').textContent = alunoAtual.nome_aluno;
    const meta = [`RA: ${alunoAtual.ra}`];
    if (alunoAtual.serie) meta.push(alunoAtual.serie + (alunoAtual.turma ? ' ' + alunoAtual.turma : ''));
    document.getElementById('totemAlunoMeta').textContent = meta.join(' · ');
    document.getElementById('totemAlunoEmprestimos').textContent =
        `${alunoAtual.emprestimosAtivos} ativo${alunoAtual.emprestimosAtivos !== 1 ? 's' : ''}`;

    setEtapa(2);
    irParaTela('tag');
}

async function buscarLivro() {
    const codigo   = document.getElementById('inputTag').value.trim();
    const inputEl  = document.getElementById('inputTag');
    limparAlerta('erroTag');

    if (!codigo) {
        mostrarAlerta('erroTag', 'Aproxime o livro do leitor ou insira o código manualmente.');
        inputEl.focus();
        return;
    }

    inputEl.disabled = true;

    try {

        const isCodigoInterno = codigo.toUpperCase().startsWith('LIV-');
        const coluna = isCodigoInterno ? 'codigo_interno' : 'codigo_rfid';
        const valor  = isCodigoInterno ? codigo.toUpperCase() : codigo;

        const { data: exemplar, error } = await supabaseClient
            .from('exemplares')
            .select(`
                id,
                codigo_rfid,
                codigo_interno,
                status,
                livros (titulo, autor, isbn)
            `)
            .eq(coluna, valor)
            .maybeSingle();

        if (error) throw error;

        if (!exemplar) {
            mostrarAlerta('erroTag', 'Livro não encontrado. Verifique o código ou procure um funcionário.');
            inputEl.value = '';
            inputEl.disabled = false;
            inputEl.focus();
            return;
        }

        if (exemplar.status === 'Emprestado') {

            const { data: empAluno } = await supabaseClient
                .from('emprestimos')
                .select('aluno_ra')
                .eq('exemplar_id', exemplar.id)
                .eq('status', 'Ativo')
                .maybeSingle();

            if (empAluno?.aluno_ra === alunoAtual.ra) {
                mostrarAlerta('erroTag', 'Você já tem este livro emprestado.', 'aviso');
            } else {
                mostrarAlerta('erroTag', 'Este exemplar não está disponível no momento.');
            }
            inputEl.value = '';
            inputEl.disabled = false;
            inputEl.focus();
            return;
        }

        exemplarAtual = exemplar;

        const dataDev    = new Date(); dataDev.setDate(dataDev.getDate() + DIAS_EMPRESTIMO);
        const prazoStr   = dataDev.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

        const titulo  = exemplar.livros?.titulo || exemplar.codigo_interno || exemplar.codigo_rfid;
        const autor   = exemplar.livros?.autor  || '—';

        document.getElementById('confAlunoNome').textContent  = alunoAtual.nome_aluno;
        document.getElementById('confAlunoMeta').textContent  =
            `RA: ${alunoAtual.ra}` + (alunoAtual.serie ? ` · ${alunoAtual.serie}` : '');
        document.getElementById('confLivroTitulo').textContent = titulo;
        document.getElementById('confLivroAutor').textContent  = autor;
        document.getElementById('confPrazo').textContent       = prazoStr;
        document.getElementById('confDias').textContent        = `${DIAS_EMPRESTIMO} dias corridos`;

        setEtapa(3);
        irParaTela('confirmar');

    } catch (err) {
        console.error('buscarLivro:', err);
        mostrarAlerta('erroTag', 'Erro de conexão. Tente novamente.');
        inputEl.disabled = false;
        inputEl.focus();
    }
}

async function confirmarEmprestimo() {
    if (!alunoAtual || !exemplarAtual) return;

    const btn = document.getElementById('btnConfirmar');
    btn.disabled = true;
    btn.innerHTML = '<i class="bi bi-hourglass-split"></i> Registrando…';
    limparAlerta('erroConfirmar');

    const hoje = new Date();

    const dataPrevista   = new Date(); dataPrevista.setDate(hoje.getDate() + DIAS_EMPRESTIMO);
    const dataAviso      = new Date(); dataAviso.setDate(hoje.getDate() + DIAS_AVISO);
    const dataAvisoAtr   = new Date(); dataAvisoAtr.setDate(hoje.getDate() + DIAS_AVISO_ATRASO);

    const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    try {

        const { data: novoEmp, error: eEmp } = await supabaseClient
            .from('emprestimos')
            .insert([{
                aluno_ra:             alunoAtual.ra,
                exemplar_id:          exemplarAtual.id,
                data_prevista:        fmt(dataPrevista),
                data_aviso_expiracao: fmt(dataAviso),
                data_aviso_atraso:    fmt(dataAvisoAtr),
                status:               'Ativo',
            }])
            .select('id')
            .single();

        if (eEmp) throw eEmp;

        const { error: eEx } = await supabaseClient
            .from('exemplares')
            .update({ status: 'Emprestado' })
            .eq('id', exemplarAtual.id);

        if (eEx) throw eEx;

        const titulo = exemplarAtual.livros?.titulo || exemplarAtual.codigo_interno || exemplarAtual.codigo_rfid;
        await supabaseClient
            .from('historico_atividades')
            .insert([{
                usuario_nome:  alunoAtual.nome_aluno,
                usuario_cargo: 'Aluno (Totem)',
                acao:          'emprestimo',
                descricao:     `Empréstimo via totem: "${titulo}" — RA ${alunoAtual.ra}`,
            }]);

        _enviarEmailConfirmacao(novoEmp?.id);
        _enviarWhatsAppConfirmacao(alunoAtual, titulo, dataPrevista.toLocaleDateString('pt-BR'));

        const prazoStr = dataPrevista.toLocaleDateString('pt-BR', {
            day: '2-digit', month: 'long', year: 'numeric'
        });
        document.getElementById('sucessoDesc').textContent =
            `"${titulo}" emprestado para ${alunoAtual.nome_aluno}.`;
        document.getElementById('sucessoPrazo').textContent = prazoStr;

        irParaTela('sucesso');
        _iniciarCountdownSucesso();

    } catch (err) {
        console.error('confirmarEmprestimo:', err);
        mostrarAlerta('erroConfirmar',
            'Erro ao registrar o empréstimo. Tente novamente ou procure um funcionário.');
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-circle-fill"></i> Confirmar Empréstimo';
    }
}

function _enviarEmailConfirmacao(emprestimoId) {
    if (!emprestimoId) return;
    const base = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
        ? 'http://127.0.0.1:3000' : '';
    fetch(`${base}/api/email/confirmacao-emprestimo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emprestimoId })
    })
        .then(r => r.json())
        .then(d => { if (!d.sucesso) console.warn('E-mail de confirmação não enviado:', d.erro); })
        .catch(err => console.warn('E-mail de confirmação não enviado:', err.message));
}

async function _enviarWhatsAppConfirmacao(aluno, titulo, dataDevolucao) {
    if (!aluno.telefone) return;
    try {
        const resp = await fetch(`${ChatbotAPI.baseUrl}/api/primeiro-emprestimo/${encodeURIComponent(aluno.ra)}`);
        const { primeiro } = await resp.json();
        if (primeiro) await ChatbotAPI.enviarBoasVindas(aluno.nome_aluno, aluno.telefone);
    } catch (err) {
        console.warn('Boas-vindas não enviada:', err.message);
    }
    try {
        const resultado = await ChatbotAPI.enviarConfirmacaoEmprestimo(aluno.nome_aluno, aluno.telefone, titulo, dataDevolucao);
        if (!resultado.sucesso) console.warn('WhatsApp de confirmação não enviado:', resultado.erro);
    } catch (err) {
        console.warn('WhatsApp de confirmação não enviado:', err.message);
    }
}

function voltarParaRA() {
    _pararTudo();
    alunoAtual    = null;
    exemplarAtual = null;
    document.getElementById('inputRA').value  = '';
    document.getElementById('inputTag').value = '';
    document.getElementById('inputTag').disabled = false;
    limparAlerta('erroRA');
    limparAlerta('erroTag');
    limparAlerta('erroConfirmar');
    setEtapa(1);
    irParaTela('ra');
}

function voltarParaTag() {
    exemplarAtual = null;
    document.getElementById('inputTag').value    = '';
    document.getElementById('inputTag').disabled = false;
    limparAlerta('erroTag');
    setEtapa(2);
    irParaTela('tag');
}

function resetarTotem() { voltarParaRA(); }

function _iniciarCountdownSucesso() {
    let n = 8;
    document.getElementById('countdownNum').textContent = n;
    _timerSucesso = setInterval(() => {
        n--;
        document.getElementById('countdownNum').textContent = n;
        if (n <= 0) { clearInterval(_timerSucesso); resetarTotem(); }
    }, 1000);
}

function _iniciarTimeout() {
    _pararTimeout();
    _timerTimeout = setTimeout(_mostrarAvisoTimeout, (TIMEOUT_TOTAL - TIMEOUT_AVISO) * 1000);
}

function _pararTimeout() {
    if (_timerTimeout)   { clearTimeout(_timerTimeout);    _timerTimeout   = null; }
    if (_timerCountdown) { clearInterval(_timerCountdown); _timerCountdown = null; }
    document.getElementById('timeoutOverlay').classList.remove('visivel');
}

function _pararTudo() {
    _pararTimeout();
    if (_timerSucesso) { clearInterval(_timerSucesso); _timerSucesso = null; }
}

function _mostrarAvisoTimeout() {
    let n = TIMEOUT_AVISO;
    document.getElementById('timeoutNum').textContent = n;
    document.getElementById('timeoutOverlay').classList.add('visivel');
    _timerCountdown = setInterval(() => {
        n--;
        document.getElementById('timeoutNum').textContent = n;
        if (n <= 0) { clearInterval(_timerCountdown); resetarTotem(); }
    }, 1000);
}

function cancelarTimeout() {
    _pararTimeout();
    _iniciarTimeout();
    if (telaAtual === 'tag') document.getElementById('inputTag')?.focus();
}

function _resetarTimerInteracao() {
    if (_senhaAberta()) return;
    if (telaAtual !== 'ra' && telaAtual !== 'sucesso') _iniciarTimeout();
}

function _manterFocoTag(e) {
    if (telaAtual !== 'tag') return;
    const tag = e.target.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'A') return;
    setTimeout(() => { if (telaAtual === 'tag') document.getElementById('inputTag')?.focus(); }, 60);
}

const LINHAS_TECLADO = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM-'];
let tecladoAlvo = null;

function montarTeclado() {
    const el = document.getElementById('tecladoVirtual');
    const tecla = c => `<button type="button" class="tecla" data-tecla="${c}">${c}</button>`;

    el.innerHTML = LINHAS_TECLADO.map((linha, i) => `
        <div class="teclado-linha">
            ${[...linha].map(tecla).join('')}
            ${i === LINHAS_TECLADO.length - 1
                ? '<button type="button" class="tecla tecla-apagar" data-tecla="apagar" aria-label="Apagar"><i class="bi bi-backspace-fill"></i></button>'
                : ''}
        </div>`).join('') + `
        <div class="teclado-linha">
            <button type="button" class="tecla tecla-acao" data-tecla="fechar" id="teclaFechar"><i class="bi bi-keyboard"></i> Fechar</button>
            <button type="button" class="tecla tecla-acao" data-tecla="limpar"><i class="bi bi-eraser"></i> Limpar</button>
            <button type="button" class="tecla tecla-ok" data-tecla="ok"><i class="bi bi-check-lg"></i> OK</button>
        </div>`;

    el.addEventListener('pointerdown', e => e.preventDefault());
    el.addEventListener('click', e => {
        const botao = e.target.closest('[data-tecla]');
        if (botao) pressionarTecla(botao.dataset.tecla);
    });
}

function pressionarTecla(tecla) {
    const input = document.getElementById(tecladoAlvo);
    if (!input || input.disabled) return;
    _resetarTimerInteracao();

    if (tecla === 'fechar') { fecharTeclado(); return; }
    if (tecla === 'ok') {
        if (tecladoAlvo === 'inputRA') buscarAluno();
        else buscarLivro();
        return;
    }
    if (tecla === 'apagar')      input.value = input.value.slice(0, -1);
    else if (tecla === 'limpar') input.value = '';
    else                         input.value += tecla;
    input.focus();
}

function abrirTeclado(inputId) {
    tecladoAlvo = inputId;
    document.getElementById('tecladoVirtual').hidden = false;
    document.body.classList.add('teclado-aberto');

    document.getElementById('teclaFechar').hidden = inputId === 'inputRA';
    document.getElementById('btnTecladoTag')?.classList.toggle('ativo', inputId === 'inputTag');
    document.getElementById(inputId)?.focus();
}

function fecharTeclado() {
    tecladoAlvo = null;
    document.getElementById('tecladoVirtual').hidden = true;
    document.body.classList.remove('teclado-aberto');
    document.getElementById('btnTecladoTag')?.classList.remove('ativo');
}

function alternarTeclado(inputId) {
    if (tecladoAlvo === inputId) fecharTeclado();
    else abrirTeclado(inputId);
}

let _senhaDigitada = '';
let _timerSenha    = null;

function _senhaAberta() {
    return document.getElementById('pinOverlay').classList.contains('visivel');
}

function _desenharSenha() {
    document.querySelectorAll('#pinPontos span').forEach((ponto, i) => {
        ponto.classList.toggle('preenchido', i < _senhaDigitada.length);
    });
}

function _reiniciarTimerSenha() {
    clearTimeout(_timerSenha);
    _timerSenha = setTimeout(fecharSenhaSaida, TIMEOUT_SENHA * 1000);
}

function abrirSenhaSaida() {
    _pararTimeout();
    _senhaDigitada = '';
    _desenharSenha();
    document.getElementById('pinMensagem').textContent = 'Digite a senha de 4 dígitos';
    document.getElementById('pinMensagem').classList.remove('erro');
    document.getElementById('pinOverlay').classList.add('visivel');
    _reiniciarTimerSenha();
}

function fecharSenhaSaida() {
    clearTimeout(_timerSenha);
    _senhaDigitada = '';
    document.getElementById('pinOverlay').classList.remove('visivel');
    _resetarTimerInteracao();
    if (telaAtual === 'tag') document.getElementById('inputTag')?.focus();
}

function _pressionarSenha(tecla) {
    _reiniciarTimerSenha();
    if (tecla === 'apagar') {
        _senhaDigitada = _senhaDigitada.slice(0, -1);
        _desenharSenha();
        return;
    }
    if (_senhaDigitada.length >= 4) return;

    _senhaDigitada += tecla;
    _desenharSenha();
    if (_senhaDigitada.length < 4) return;

    if (_senhaDigitada === SENHA_SAIDA) {
        window.location.href = '/Fronted sistema/dashboard/dashboard.html';
        return;
    }

    const mensagem = document.getElementById('pinMensagem');
    const card     = document.getElementById('pinCard');
    mensagem.textContent = 'Senha incorreta. Tente novamente.';
    mensagem.classList.add('erro');
    card.classList.remove('tremer');
    void card.offsetWidth;
    card.classList.add('tremer');
    setTimeout(() => { _senhaDigitada = ''; _desenharSenha(); }, 350);
}

document.addEventListener('DOMContentLoaded', () => {
    _atualizarRelogio();
    setInterval(_atualizarRelogio, 1000);
    montarTeclado();

    setEtapa(1);
    irParaTela('ra');

    document.getElementById('pinTeclado').addEventListener('click', e => {
        const botao = e.target.closest('[data-pin]');
        if (botao) _pressionarSenha(botao.dataset.pin);
    });

    document.addEventListener('keydown', e => {
        if (!_senhaAberta()) return;
        e.preventDefault();
        e.stopPropagation();
        if (/^[0-9]$/.test(e.key))      _pressionarSenha(e.key);
        else if (e.key === 'Backspace') _pressionarSenha('apagar');
        else if (e.key === 'Escape')    fecharSenhaSaida();
    }, true);

    document.addEventListener('click',      _manterFocoTag);
    document.addEventListener('touchstart', _resetarTimerInteracao, { passive: true });
    document.addEventListener('keydown',    _resetarTimerInteracao);

    document.getElementById('inputTag').addEventListener('blur', () => {
        if (telaAtual === 'tag') {
            setTimeout(() => { if (telaAtual === 'tag') document.getElementById('inputTag')?.focus(); }, 120);
        }
    });
});
