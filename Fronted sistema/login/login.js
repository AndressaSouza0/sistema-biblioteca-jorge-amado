const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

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

function ativarLoading(btn, ativo) {
    const textoEl   = btn.querySelector('.btn-texto');
    const iconeEl   = btn.querySelector('.btn-icone');
    const loadingEl = btn.querySelector('.btn-loading');

    btn.disabled     = ativo;
    textoEl.textContent  = ativo ? (btn.id === 'btn-login' ? 'Entrando…' : 'Criando conta…') : (btn.id === 'btn-login' ? 'Entrar na biblioteca' : 'Criar conta');
    if (iconeEl)   iconeEl.style.display   = ativo ? 'none' : '';
    if (loadingEl) loadingEl.style.display = ativo ? 'flex' : 'none';
}

function exibirAlerta(id, mensagem, tipo) {
    const el = document.getElementById(id);
    el.innerHTML = `<i class="bi bi-${tipo === 'sucesso' ? 'check-circle' : 'exclamation-circle'}"></i> ${mensagem}`;
    el.className = `alerta ${tipo}`;

    if (tipo === 'erro') {
        const form = el.closest('.formulario');
        if (form) {
            form.classList.add('chacoalhar');
            form.addEventListener('animationend', () => form.classList.remove('chacoalhar'), { once: true });
        }
    }

    clearTimeout(el._timer);
    el._timer = setTimeout(() => { el.className = 'alerta'; el.textContent = ''; }, 5000);
}

function limparAlertas() {
    ['alerta-login','alerta-cadastro'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.className = 'alerta'; el.textContent = ''; }
    });
}

async function fazerLogin(evento) {
    evento.preventDefault();
    const btn   = document.getElementById('btn-login');
    const email = document.getElementById('l-email').value.trim();
    const senha = document.getElementById('l-senha').value;

    ativarLoading(btn, true);

    try {

        const { data, error } = await supabaseClient.rpc('fazer_login', { p_email: email, p_senha: senha });

        if (error) throw error;
        if (!data) {
            exibirAlerta('alerta-login', 'E-mail ou senha incorretos.', 'erro');
            ativarLoading(btn, false);
            return;
        }

        sessionStorage.setItem('admin', JSON.stringify({
            id: data.id,
            nome: data.nome,
            email: data.email,
            cargo: data.cargo,
            token: data.token
        }));

        exibirAlerta('alerta-login', 'Login realizado com sucesso! Redirecionando…', 'sucesso');
        setTimeout(() => {
            window.location.href = '/Fronted sistema/dashboard/dashboard.html';
        }, 1200);

    } catch (err) {
        console.error('Erro no login:', err);
        exibirAlerta('alerta-login', `Erro: ${err.message || 'Tente novamente.'}`, 'erro');
        ativarLoading(btn, false);
    }
}

async function esqueceuSenha() {
    const campo = document.getElementById('l-email');
    const email = campo.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        exibirAlerta('alerta-login', 'Digite seu e-mail no campo acima e clique de novo em "Esqueci a senha".', 'erro');
        campo.focus();
        return false;
    }

    const link = document.getElementById('link-esqueci');
    link.style.pointerEvents = 'none';
    try {
        const servidor = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
            ? 'http://127.0.0.1:3000' : '';
        const resp  = await fetch(`${servidor}/api/esqueci-senha`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        const dados = await resp.json();
        if (dados.sucesso) exibirAlerta('alerta-login', `${dados.mensagem} Confira sua caixa de entrada e o spam.`, 'sucesso');
        else exibirAlerta('alerta-login', dados.erro || 'Não foi possível enviar agora. Tente novamente.', 'erro');
    } catch {
        exibirAlerta('alerta-login', 'Sem conexão com o servidor. Tente novamente ou procure o administrador.', 'erro');
    } finally {
        link.style.pointerEvents = '';
    }
    return false;
}

function criarLivrosAnimados() {
    const container = document.getElementById('livros-bg');
    if (!container) return;
    const cores = ['#8ab4f8', '#5b8def', '#c9dbfb', '#f5c84c', '#ffffff'];

    for (let i = 0; i < 12; i++) {
        const livro   = document.createElement('div');
        const duracao = Math.random() * 14 + 16;
        livro.className = 'livro-particula';
        livro.style.cssText = `
            left: ${Math.random() * 92 + 4}%;
            width: ${Math.random() * 14 + 12}px;
            height: ${Math.random() * 34 + 40}px;
            background: ${cores[Math.floor(Math.random() * cores.length)]};
            animation-duration: ${duracao}s;
            animation-delay: ${-(Math.random() * duracao)}s;
            --op: ${(Math.random() * 0.08 + 0.06).toFixed(2)};
        `;
        container.appendChild(livro);
    }
}

document.addEventListener('DOMContentLoaded', criarLivrosAnimados);
