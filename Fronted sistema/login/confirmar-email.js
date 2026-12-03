const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const token = new URLSearchParams(location.search).get('token');

let emailConfirmado = '';

function mostrarEstado(id) {
    document.querySelectorAll('.estado').forEach(el => el.classList.remove('visivel'));
    document.getElementById(id).classList.add('visivel');

    const etapa = { 'estado-email': 1, 'estado-formulario': 2 }[id];
    document.getElementById('etapas').hidden = !etapa;
    if (etapa) {
        document.getElementById('etapa-1').className = `etapa ${etapa === 1 ? 'atual' : 'feita'}`;
        document.getElementById('etapa-2').className = `etapa ${etapa === 2 ? 'atual' : ''}`;
    }
}

function mostrarErro(msg) {
    document.getElementById('msg-erro').textContent = msg;
    mostrarEstado('estado-erro');
}

async function linkValido() {
    const { data } = await supabaseClient.rpc('link_redefinicao_valido', { p_link: token });
    return data === true;
}

async function inicializar() {
    if (!token) {
        mostrarErro('Link inválido. Peça um novo link ao administrador ou use "Esqueci a senha" no login.');
        return;
    }

    if (!await linkValido()) {
        mostrarErro('Link inválido, expirado ou já utilizado. Peça um novo link ao administrador ou use "Esqueci a senha" no login.');
        return;
    }

    mostrarEstado('estado-email');
    document.getElementById('email-confirmacao').focus();
}

async function confirmarEmail(evento) {
    evento.preventDefault();

    const digitado = document.getElementById('email-confirmacao').value.trim().toLowerCase();

    const { data, error } = await supabaseClient.rpc('confirmar_email_redefinicao', { p_link: token, p_email: digitado });
    if (error) {
        mostrarAlerta('alerta-email', 'Erro de conexão. Tente novamente.', 'erro');
        return;
    }

    if (!data?.ok) {
        if (!data || data.restantes <= 0) {
            mostrarErro('Muitas tentativas com e-mail incorreto ou link expirado. Peça um novo link ao administrador ou use "Esqueci a senha" no login.');
            return;
        }
        mostrarAlerta('alerta-email',
            `Este não é o e-mail para o qual o link foi enviado. (${data.restantes} tentativa(s) restante(s))`, 'erro');
        return;
    }

    emailConfirmado = digitado;
    if (data.tipo === 'convite') {

        document.getElementById('titulo-formulario').textContent = 'Crie sua senha';
        document.getElementById('texto-formulario').textContent  = 'Seu e-mail foi confirmado. Crie a senha de acesso ao sistema.';
        document.getElementById('titulo-sucesso').textContent    = 'Conta ativada!';
        document.getElementById('texto-sucesso').textContent     = 'Sua senha foi criada e você já pode entrar no sistema.';
    }
    document.getElementById('nome-reset').textContent = (data.nome || '').split(' ')[0] || data.nome;
    mostrarEstado('estado-formulario');
    document.getElementById('nova-senha').focus();
}

function verSenha(inputId, btn) {
    const input = document.getElementById(inputId);
    const icone = btn.querySelector('i');
    if (input.type === 'password') {
        input.type = 'text';
        icone.classList.replace('bi-eye', 'bi-eye-slash');
    } else {
        input.type = 'password';
        icone.classList.replace('bi-eye-slash', 'bi-eye');
    }
}

function verificarForca(valor) {
    const wrapper = document.getElementById('forca-senha');
    const texto   = document.getElementById('texto-forca');
    const barras  = ['b1', 'b2', 'b3', 'b4'].map(id => document.getElementById(id));

    if (!valor) { wrapper.classList.remove('visivel'); return; }
    wrapper.classList.add('visivel');

    let pontos = 0;
    if (valor.length >= 8)           pontos++;
    if (/[A-Z]/.test(valor))         pontos++;
    if (/[0-9]/.test(valor))         pontos++;
    if (/[^A-Za-z0-9]/.test(valor))  pontos++;

    const config = [
        { cor: '#e53e3e', label: 'Muito fraca' },
        { cor: '#f59f00', label: 'Fraca' },
        { cor: '#1a73e8', label: 'Boa' },
        { cor: '#0ca678', label: 'Forte' },
    ];
    barras.forEach((b, i) => { b.style.background = i < pontos ? config[pontos - 1].cor : '#e0e4e9'; });
    if (pontos > 0) { texto.textContent = config[pontos - 1].label; texto.style.color = config[pontos - 1].cor; }
    else texto.textContent = '';
}

function mostrarAlerta(alertaId, msg, tipo) {
    const el = document.getElementById(alertaId);
    el.innerHTML = `<i class="bi bi-${tipo === 'sucesso' ? 'check-circle' : 'exclamation-circle'}"></i> `;
    el.append(msg);
    el.className = `alerta ${tipo}`;
    if (tipo === 'erro') {
        const form = el.closest('form');
        if (form) {
            form.classList.add('chacoalhar');
            form.addEventListener('animationend', () => form.classList.remove('chacoalhar'), { once: true });
        }
    }
    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.className = 'alerta'; el.textContent = ''; }, 5500);
}

async function redefinirSenha(evento) {
    evento.preventDefault();

    const novaSenha = document.getElementById('nova-senha').value;
    const confirmar = document.getElementById('confirmar-senha').value;
    const btn       = document.getElementById('btn-redefinir');
    const textoEl   = btn.querySelector('.btn-texto');
    const iconeEl   = btn.querySelector('.btn-icone');

    const restaurarBotao = () => {
        btn.disabled = false;
        textoEl.textContent = 'Salvar nova senha';
        if (iconeEl) iconeEl.style.display = '';
    };

    if (novaSenha.length < 8) {
        mostrarAlerta('alerta-reset', 'A senha deve ter ao menos 8 caracteres.', 'erro');
        return;
    }
    if (novaSenha !== confirmar) {
        mostrarAlerta('alerta-reset', 'As senhas não coincidem.', 'erro');
        return;
    }

    btn.disabled = true;
    textoEl.textContent = 'Salvando…';
    if (iconeEl) iconeEl.style.display = 'none';

    try {

        const { data: ok, error } = await supabaseClient.rpc('redefinir_senha',
            { p_link: token, p_email: emailConfirmado, p_senha: novaSenha });
        if (error) throw error;
        if (!ok) {
            mostrarAlerta('alerta-reset', 'Este link expirou. Peça um novo link ao administrador ou use "Esqueci a senha" no login.', 'erro');
            restaurarBotao();
            return;
        }

        mostrarEstado('estado-sucesso');
        setTimeout(() => {
            window.location.href = 'login.html';
        }, 3000);

    } catch (err) {
        console.error('Erro ao redefinir senha:', err);
        mostrarAlerta('alerta-reset', 'Erro ao salvar. Tente novamente.', 'erro');
        restaurarBotao();
    }
}

document.addEventListener('DOMContentLoaded', inicializar);
