const SUPABASE_URL = 'https://sygtwdcdjtbslcavelqp.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5Z3R3ZGNkanRic2xjYXZlbHFwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUwNzQxNTgsImV4cCI6MjA5MDY1MDE1OH0.TlvsoZkzLjKimaqvqMrekWLlWL7dvOfLtimJOTr8htU';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const CORES_GENEROS = ['--g1', '--g2', '--g3', '--g4', '--g5'];

function corTema(nome) {
    return getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
}

function esc(txt) {
    return String(txt ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

document.addEventListener('DOMContentLoaded', () => {
    if (typeof exigirPermissao === 'function') exigirPermissao('dashboard');
    if (typeof aplicarPermissoes === 'function') aplicarPermissoes();
    exibirDataESaudacao();
    carregarDashboard();
    carregarUsuario();
});

async function gerarRelatorio() {
    const btn     = document.getElementById('btnGerarRelatorio');
    const textoEl = btn.querySelector('.btn-texto');
    textoEl.textContent = 'Gerando…';
    btn.disabled = true;

    try {

        const hojeInicio = new Date(); hojeInicio.setHours(0,0,0,0);
        const semanaInicio = new Date(hojeInicio);
        semanaInicio.setDate(hojeInicio.getDate() - 6);

        const [rLivrosDetalhados, rAlunos, rEmp, rExemp, rDoacoes, rGeneros] = await Promise.all([
            supabaseClient.from('livros')
                .select('isbn, titulo, autor, genero, created_at, exemplares(id)')
                .order('created_at', { ascending: false }),
            supabaseClient.from('alunos').select('status'),
            supabaseClient.from('emprestimos')
                .select('id,status,data_prevista,created_at,alunos(nome_aluno,ra,serie,turma),exemplares(livros(titulo,isbn))')
                .order('created_at', { ascending: false }),
            supabaseClient.from('exemplares').select('status'),
            supabaseClient.from('doacoes')
                .select('nome_doador,titulo,genero,created_at')
                .order('created_at', { ascending: false }),
            supabaseClient.from('generos').select('nome', { count: 'exact', head: true })
        ]);

        const livrosDetalhados = rLivrosDetalhados.data || [];
        const emps     = rEmp.data     || [];
        const alunos   = rAlunos.data  || [];
        const exemps   = rExemp.data   || [];
        const doacoes  = rDoacoes.data || [];

        const livrosMap = {};
        livrosDetalhados.forEach(l => { livrosMap[l.isbn] = l.exemplares?.length || 0; });

        const livrosHoje = livrosDetalhados.filter(l => {
            const d = new Date(l.created_at); d.setHours(0,0,0,0);
            return d.getTime() === hojeInicio.getTime();
        });
        const doacoesHoje = doacoes.filter(d => {
            const dt = new Date(d.created_at); dt.setHours(0,0,0,0);
            return dt.getTime() === hojeInicio.getTime();
        });

        const bloqueados  = alunos.filter(a => a.status === 'Bloqueado').length;
        const disponiveis = exemps.filter(e => e.status === 'Disponível').length;
        const ativos      = emps.filter(e => e.status === 'Ativo').length;
        const atrasados   = emps.filter(e => {
            if (e.status === 'Devolvido') return false;
            const dv = new Date(e.data_prevista + 'T00:00:00'); dv.setHours(0,0,0,0);
            return hojeInicio > dv;
        });
        const empHoje   = emps.filter(e => {
            const d = new Date(e.created_at); d.setHours(0,0,0,0);
            return d.getTime() === hojeInicio.getTime();
        });
        const empSemana = emps.filter(e => new Date(e.created_at) >= semanaInicio);

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const PW = doc.internal.pageSize.getWidth();
        const PH = doc.internal.pageSize.getHeight();
        const ML = 14, MR = PW - 14;
        const AZUL     = [26, 115, 232];
        const VERDE    = [12, 166, 120];
        const VERMELHO = [229, 62, 62];
        const ROSA     = [208, 18, 100];
        const ROXO     = [124, 58, 237];
        const ESCURO   = [29, 29, 31];
        const CINZA    = [95, 99, 104];
        const agora    = new Date();
        let y = 0;

        doc.setFillColor(...AZUL);
        doc.rect(0, 0, PW, 30, 'F');

        doc.setFillColor(255, 255, 255);
        doc.circle(ML + 8, 15, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...AZUL);
        doc.text('BJA', ML + 5.5, 17.5);

        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(15);
        doc.text('Biblioteca Jorge Amado', ML + 21, 12);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(180, 210, 255);
        doc.text('Relatório Gerencial', ML + 21, 21);

        const dataStr = agora.toLocaleDateString('pt-BR', { weekday:'long', day:'2-digit', month:'long', year:'numeric' });
        const horaStr = agora.toLocaleTimeString('pt-BR', { hour:'2-digit', minute:'2-digit' });
        doc.setFontSize(8);
        doc.setTextColor(210, 230, 255);
        doc.text(`Gerado em ${horaStr}`, MR, 12, { align: 'right' });
        doc.setTextColor(180, 210, 255);
        doc.text(dataStr, MR, 21, { align: 'right' });

        y = 38;

        function secao(titulo, cor) {
            if (y > PH - 50) { doc.addPage(); y = 14; }
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(...ESCURO);
            doc.text(titulo, ML, y);
            doc.setDrawColor(...(cor || AZUL));
            doc.setLineWidth(0.6);
            doc.line(ML, y + 1.8, ML + doc.getTextWidth(titulo), y + 1.8);
            y += 7;
        }

        function semDados(msg) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8.5);
            doc.setTextColor(...CINZA);
            doc.text(msg, ML, y + 2);
            y += 11;
        }

        function tabela(cabecalhos, linhas, corCabecalho, corAlternada) {
            doc.autoTable({
                startY: y,
                head: [cabecalhos],
                body: linhas,
                theme: 'plain',
                headStyles: {
                    fillColor: corCabecalho || AZUL,
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    fontSize: 8,
                    cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }
                },
                bodyStyles: {
                    fontSize: 8,
                    cellPadding: { top: 2.5, bottom: 2.5, left: 4, right: 4 },
                    textColor: ESCURO
                },
                alternateRowStyles: { fillColor: corAlternada || [248, 249, 252] },
                margin: { left: ML, right: 14 },
                tableLineColor: [224, 228, 233],
                tableLineWidth: 0.2,
                styles: { overflow: 'ellipsize' }
            });
            y = doc.lastAutoTable.finalY + 9;
        }

        function statusEmprestimo(e) {
            if (e.status === 'Devolvido') return 'Devolvido';
            return new Date(e.data_prevista + 'T23:59:59') < new Date() ? 'Atrasado' : 'Em dia';
        }

        secao('RESUMO GERAL');

        const kpis = [
            { label: 'Livros cadastrados',    val: livrosDetalhados.length,   cor: AZUL },
            { label: 'Alunos ativos',         val: alunos.length - bloqueados, cor: ROXO },
            { label: 'Empréstimos ativos',    val: ativos,                    cor: VERDE },
            { label: 'Em atraso',             val: atrasados.length,          cor: VERMELHO },
            { label: 'Exemplares disponíveis',val: `${disponiveis}/${exemps.length}`, cor: [2,132,199] },
            { label: 'Doações registradas',   val: doacoes.length,            cor: ROSA },
            { label: 'Alunos bloqueados',     val: bloqueados,                cor: [217,119,6] },
            { label: 'Gêneros literários',    val: rGeneros.count ?? 0,       cor: [101,163,13] },
        ];

        const cW = (PW - 28 - 9) / 4;
        const cH = 18;

        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 4; col++) {
                const k  = kpis[row * 4 + col];
                const cx = ML + col * (cW + 3);
                const cy = y + row * (cH + 3);

                doc.setFillColor(240, 242, 245);
                doc.roundedRect(cx, cy, cW, cH, 2, 2, 'F');
                doc.setFillColor(...k.cor);
                doc.roundedRect(cx, cy, 2.5, cH, 1, 1, 'F');

                doc.setFont('helvetica', 'bold');
                doc.setFontSize(13);
                doc.setTextColor(...k.cor);
                doc.text(String(k.val), cx + 7, cy + 9);

                doc.setFont('helvetica', 'normal');
                doc.setFontSize(6.5);
                doc.setTextColor(...CINZA);
                doc.text(doc.splitTextToSize(k.label, cW - 8), cx + 7, cy + 14);
            }
        }
        y += 2 * (cH + 3) + 10;

        const VERDE_FOLHA = [101, 163, 13];
        secao(`LIVROS CADASTRADOS HOJE  (${livrosHoje.length})`, VERDE_FOLHA);
        if (livrosHoje.length === 0) {
            semDados('Nenhum livro cadastrado hoje.');
        } else {
            tabela(
                ['Título', 'Autor', 'Gênero', 'Exemplares'],
                livrosHoje.map(l => [
                    l.titulo || '—',
                    l.autor  || '—',
                    l.genero || '—',
                    String(l.exemplares?.length || 0)
                ]),
                VERDE_FOLHA, [245, 252, 237]
            );
        }

        secao(`DOAÇÕES DO DIA  (${doacoesHoje.length})`, ROSA);
        if (doacoesHoje.length === 0) {
            semDados('Nenhuma doação registrada hoje.');
        } else {
            tabela(
                ['Doador', 'Título do Livro', 'Gênero'],
                doacoesHoje.map(d => [
                    d.nome_doador || '—',
                    d.titulo      || '—',
                    d.genero      || '—'
                ]),
                ROSA, [255, 245, 250]
            );
        }

        secao(`EMPRÉSTIMOS DE HOJE  (${empHoje.length})`, AZUL);
        if (empHoje.length === 0) {
            semDados('Nenhum empréstimo registrado hoje.');
        } else {
            tabela(
                ['Aluno', 'RA', 'Série', 'Turma', 'Livro', 'Exemplares', 'Status'],
                empHoje.map(e => [
                    e.alunos?.nome_aluno || '—',
                    e.alunos?.ra         || '—',
                    e.alunos?.serie      || '—',
                    e.alunos?.turma      || '—',
                    e.exemplares?.livros?.titulo || '—',
                    String(livrosMap[e.exemplares?.livros?.isbn] ?? '—'),
                    statusEmprestimo(e)
                ]),
                AZUL, [248, 249, 252]
            );
        }

        secao(`EMPRÉSTIMOS DOS ÚLTIMOS 7 DIAS  (${empSemana.length})`, VERDE);
        if (empSemana.length === 0) {
            semDados('Nenhum empréstimo nos últimos 7 dias.');
        } else {
            doc.autoTable({
                startY: y,
                head: [['Livro', 'Aluno', 'RA', 'Série / Turma', 'Empréstimo', 'Devolução', 'Status']],
                body: empSemana.slice(0, 30).map(e => [
                    e.exemplares?.livros?.titulo || '—',
                    e.alunos?.nome_aluno         || '—',
                    e.alunos?.ra                 || '—',
                    [e.alunos?.serie, e.alunos?.turma].filter(Boolean).join(' — ') || '—',
                    new Date(e.created_at).toLocaleDateString('pt-BR'),
                    new Date(e.data_prevista + 'T00:00:00').toLocaleDateString('pt-BR'),
                    statusEmprestimo(e)
                ]),
                theme: 'plain',
                headStyles: {
                    fillColor: VERDE,
                    textColor: [255, 255, 255],
                    fontStyle: 'bold',
                    fontSize: 8,
                    cellPadding: { top: 3, bottom: 3, left: 4, right: 4 }
                },
                bodyStyles: {
                    fontSize: 8,
                    cellPadding: { top: 2.5, bottom: 2.5, left: 4, right: 4 },
                    textColor: ESCURO
                },
                alternateRowStyles: { fillColor: [245, 252, 249] },
                margin: { left: ML, right: 14 },
                tableLineColor: [224, 228, 233],
                tableLineWidth: 0.2,
                columnStyles: {
                    0: { cellWidth: 46 },
                    1: { cellWidth: 40 },
                    2: { cellWidth: 16 },
                    3: { cellWidth: 22 },
                    4: { cellWidth: 20 },
                    5: { cellWidth: 20 },
                    6: { cellWidth: 18 }
                },
                styles: { overflow: 'linebreak' }
            });
            y = doc.lastAutoTable.finalY + 9;
        }

        if (atrasados.length > 0) {
            secao(`EMPRÉSTIMOS EM ATRASO  (${atrasados.length})`, VERMELHO);
            const ref = new Date(); ref.setHours(0,0,0,0);
            tabela(
                ['Aluno', 'RA', 'Série', 'Turma', 'Livro', 'Exemplares', 'Data Prevista', 'Dias em Atraso'],
                [...atrasados]
                    .sort((a, b) => new Date(a.data_prevista) - new Date(b.data_prevista))
                    .slice(0, 25)
                    .map(e => {
                        const dv = new Date(e.data_prevista + 'T00:00:00'); dv.setHours(0,0,0,0);
                        const dias = Math.floor((ref - dv) / 86400000);
                        return [
                            e.alunos?.nome_aluno || '—',
                            e.alunos?.ra         || '—',
                            e.alunos?.serie      || '—',
                            e.alunos?.turma      || '—',
                            e.exemplares?.livros?.titulo || '—',
                            String(livrosMap[e.exemplares?.livros?.isbn] ?? '—'),
                            dv.toLocaleDateString('pt-BR'),
                            `${dias} dia(s)`
                        ];
                    }),
                VERMELHO, [255, 245, 245]
            );
        }

        if (doacoes.length > 0) {
            secao(`ÚLTIMAS DOAÇÕES  (${doacoes.length})`, ROSA);
            tabela(
                ['Doador', 'Título do Livro', 'Gênero', 'Data'],
                doacoes.map(d => [
                    d.nome_doador || '—',
                    d.titulo || '—',
                    d.genero || '—',
                    new Date(d.created_at).toLocaleDateString('pt-BR')
                ]),
                ROSA, [255, 245, 250]
            );
        }

        const totalPag = doc.internal.getNumberOfPages();
        for (let p = 1; p <= totalPag; p++) {
            doc.setPage(p);
            const fy = PH - 8;
            doc.setDrawColor(220, 224, 232);
            doc.setLineWidth(0.25);
            doc.line(ML, fy - 2, MR, fy - 2);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(180, 185, 195);
            doc.text('Biblioteca Jorge Amado — Sistema de Gestão Bibliotecária', ML, fy + 1);
            doc.text(`Página ${p} de ${totalPag}`, MR, fy + 1, { align: 'right' });
        }

        const nomePDF = `relatorio-${agora.toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`;
        doc.save(nomePDF);

    } catch (err) {
        console.error('Erro ao gerar relatório:', err);
        alert('Erro ao gerar o relatório. Verifique o console (F12).');
    } finally {
        textoEl.textContent = 'Gerar Relatório PDF';
        btn.disabled = false;
    }
}

function carregarUsuario() {
    document.querySelectorAll('nav a').forEach(link => {
        const texto = link.querySelector('.nav-text');
        if (texto) link.setAttribute('data-tip', texto.textContent.trim());
    });
    const admin = JSON.parse(sessionStorage.getItem('admin') || 'null');
    if (!admin) return;
    const primeiroNome = admin.nome ? admin.nome.split(' ')[0] : '—';
    const elNome   = document.getElementById('sidebarNome');
    const elCargo  = document.getElementById('sidebarCargo');
    const elMNome  = document.getElementById('modalNome');
    const elMCargo = document.getElementById('modalCargo');
    if (elNome)   elNome.textContent   = primeiroNome;
    const inicial = admin.nome ? admin.nome.trim().charAt(0).toUpperCase() : '?';
    ['sidebarInicial', 'modalInicial'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = inicial;
    });
    if (elCargo)  elCargo.textContent  = admin.cargo  || '';
    if (elMNome)  elMNome.textContent  = admin.nome   || '—';
    if (elMCargo) elMCargo.textContent = admin.cargo  || '—';
}

function abrirModalSair() {
    document.getElementById('modalSair').classList.add('ativo');
    document.body.style.overflow = 'hidden';
}

function fecharModalSair(event) {
    if (event && event.target !== document.getElementById('modalSair')) return;
    document.getElementById('modalSair').classList.remove('ativo');
    document.body.style.overflow = '';
}

function confirmarSaida() {
    sessionStorage.removeItem('admin');
    window.location.href = '/Fronted sistema/login/login.html';
}

function exibirDataESaudacao() {
    const agora = new Date();
    const hora  = agora.getHours();
    const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';

    const admin = JSON.parse(sessionStorage.getItem('admin') || 'null');
    const primeiroNome = admin?.nome ? admin.nome.trim().split(' ')[0] : '';
    document.getElementById('saudacao').textContent = primeiroNome ? `${saudacao}, ${primeiroNome}!` : `${saudacao}!`;

    const data = agora.toLocaleDateString('pt-BR', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    });
    document.getElementById('dataAtual').textContent = data.charAt(0).toUpperCase() + data.slice(1);
}

async function carregarDashboard() {

    ['totalLivros','totalAlunos','emprestimosAtivos','emprestimosAtrasados',
     'exemplasDisponiveis','totalDoacoes','alunosBloqueados','totalGeneros'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.textContent = '…'; el.classList.add('loading'); }
    });

    try {

        const [
            resTotalLivros,
            resAlunos,
            resEmprestimos,
            resExemplares,
            resDoacoes,
            resGeneros
        ] = await Promise.all([
            supabaseClient.from('livros').select('isbn', { count: 'exact', head: true }),
            supabaseClient.from('alunos').select('status'),
            supabaseClient.from('emprestimos').select('id, status, data_prevista, created_at, alunos(nome_aluno), exemplares(codigo_rfid, livros(titulo))'),
            supabaseClient.from('exemplares').select('status'),
            supabaseClient.from('doacoes').select('nome_doador, titulo, genero, created_at', { count: 'exact' }).order('created_at', { ascending: false }).limit(5),
            supabaseClient.from('generos').select('nome', { count: 'exact', head: true })
        ]);

        const alunos        = resAlunos.data   || [];
        const totalAlunos   = alunos.length;
        const bloqueados    = alunos.filter(a => a.status === 'Bloqueado').length;

        const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
        const emprestimos = resEmprestimos.data || [];
        const ativos      = emprestimos.filter(e => e.status === 'Ativo').length;
        const atrasados   = emprestimos.filter(e => {
            if (e.status === 'Devolvido') return false;
            const dv = new Date(e.data_prevista + 'T00:00:00'); dv.setHours(0,0,0,0);
            return hoje > dv;
        });

        const exemplares    = resExemplares.data || [];
        const disponiveis   = exemplares.filter(e => e.status === 'Disponível').length;

        definirValor('totalLivros',          resTotalLivros.count ?? 0);
        definirValor('totalAlunos',          totalAlunos);
        definirValor('emprestimosAtivos',    ativos);
        definirValor('emprestimosAtrasados', atrasados.length);
        definirValor('exemplasDisponiveis',  `${disponiveis}/${exemplares.length}`);
        definirValor('totalDoacoes',         resDoacoes.count ?? resDoacoes.data?.length ?? 0);
        definirValor('alunosBloqueados',     bloqueados);
        definirValor('totalGeneros',         resGeneros.count ?? 0);

        renderizarGraficoEmprestimos(emprestimos);
        await renderizarGraficoGeneros();

        renderizarTabelaAtrasados(atrasados);
        renderizarTabelaDoacoes(resDoacoes.data || []);

    } catch (err) {
        console.error('Erro ao carregar dashboard:', err);
    }
}

function definirValor(id, valor) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('loading');
    el.textContent = valor;
}

function renderizarGraficoEmprestimos(emprestimos) {

    const meses = [];
    const contagens = [];
    const hoje = new Date();

    for (let i = 5; i >= 0; i--) {
        const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        const nomeMes = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
        meses.push(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1));

        const qtd = emprestimos.filter(e => {
            const criado = new Date(e.created_at);
            return criado.getMonth() === d.getMonth() && criado.getFullYear() === d.getFullYear();
        }).length;

        contagens.push(qtd);
    }

    dadosGraficoEmprestimos = { meses, contagens };
    desenharGraficoEmprestimos();
}

let graficoEmprestimos = null;
let dadosGraficoEmprestimos = null;

function desenharGraficoEmprestimos() {
    if (!dadosGraficoEmprestimos) return;
    const { meses, contagens } = dadosGraficoEmprestimos;
    const fonte = "'Manrope', sans-serif";

    if (graficoEmprestimos) graficoEmprestimos.destroy();

    const ctx = document.getElementById('chartEmprestimos').getContext('2d');
    graficoEmprestimos = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: meses,
            datasets: [{
                label: 'Empréstimos',
                data: contagens,

                backgroundColor: contagens.map((_, i) => i === contagens.length - 1 ? corTema('--azul') : corTema('--g5')),
                hoverBackgroundColor: corTema('--azul'),
                borderRadius: 8,
                borderSkipped: false,
                barPercentage: .55,
                categoryPercentage: .8,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: corTema('--texto'),
                    titleColor: corTema('--fundo'),
                    bodyColor: corTema('--fundo'),
                    titleFont: { family: fonte, weight: '700' },
                    bodyFont: { family: fonte },
                    padding: 10,
                    cornerRadius: 10,
                    displayColors: false,
                    callbacks: { label: c => `${c.parsed.y} empréstimo(s)` }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    border: { display: false },
                    ticks: { precision: 0, color: corTema('--suave'), font: { family: fonte, size: 12 }, padding: 8 },
                    grid: { color: corTema('--borda'), drawTicks: false }
                },
                x: {
                    border: { display: false },
                    ticks: { color: corTema('--texto-2'), font: { family: fonte, size: 12, weight: '600' } },
                    grid: { display: false }
                }
            }
        }
    });
}

new MutationObserver(() => desenharGraficoEmprestimos())
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

async function renderizarGraficoGeneros() {
    const lista = document.getElementById('legendaGeneros');
    const { data: livros } = await supabaseClient.from('livros').select('genero');
    if (!livros || livros.length === 0) {
        lista.innerHTML = '<li class="no-data">Nenhum livro cadastrado ainda.</li>';
        return;
    }

    const contagem = {};
    livros.forEach(l => {
        const g = l.genero || 'Sem gênero';
        contagem[g] = (contagem[g] || 0) + 1;
    });

    let itens = Object.entries(contagem).sort((a, b) => b[1] - a[1]);
    if (itens.length > 7) {
        const resto = itens.slice(6).reduce((soma, [, n]) => soma + n, 0);
        itens = [...itens.slice(0, 6), [`Outros (${itens.length - 6} gêneros)`, resto, true]];
    }
    const maior = Math.max(...itens.map(i => i[1]));

    lista.innerHTML = itens.map(([nome, qtd, outros], i) => `
        <li class="${outros ? 'g-outros' : ''}">
            <span class="g-nome">${esc(nome)}</span>
            <span class="g-qtd">${qtd}</span>
            <span class="g-barra"><span data-w="${(qtd / maior * 100).toFixed(1)}" style="--c:var(${outros ? '--g6' : CORES_GENEROS[i % CORES_GENEROS.length]})"></span></span>
        </li>
    `).join('');

    requestAnimationFrame(() => requestAnimationFrame(() => {
        lista.querySelectorAll('.g-barra span').forEach(b => { b.style.width = b.dataset.w + '%'; });
    }));
}

function renderizarTabelaAtrasados(atrasados) {
    const tbody = document.getElementById('tabelaAtrasados');
    const hoje  = new Date(); hoje.setHours(0,0,0,0);

    if (!atrasados.length) {
        tbody.innerHTML = `<tr><td colspan="4" class="no-data">Nenhum empréstimo em atraso 🎉</td></tr>`;
        return;
    }

    const top5 = [...atrasados]
        .sort((a, b) => new Date(a.data_prevista) - new Date(b.data_prevista))
        .slice(0, 5);

    tbody.innerHTML = top5.map(e => {
        const dv   = new Date(e.data_prevista + 'T00:00:00'); dv.setHours(0,0,0,0);
        const dias = Math.floor((hoje - dv) / (1000 * 60 * 60 * 24));
        const nome  = e.alunos?.nome_aluno  || '—';
        const livro = e.exemplares?.livros?.titulo || '—';

        return `
            <tr>
                <td title="${esc(nome)}">${esc(nome)}</td>
                <td title="${esc(livro)}">${esc(livro)}</td>
                <td>${dv.toLocaleDateString('pt-BR')}</td>
                <td><span class="badge-atraso">${dias} ${dias === 1 ? 'dia' : 'dias'}</span></td>
            </tr>
        `;
    }).join('');
}

function renderizarTabelaDoacoes(doacoes) {
    const tbody = document.getElementById('tabelaDoacoes');

    if (!doacoes.length) {
        tbody.innerHTML = `<tr><td colspan="4" class="no-data">Nenhuma doação registrada ainda.</td></tr>`;
        return;
    }

    tbody.innerHTML = doacoes.map(d => `
        <tr>
            <td title="${esc(d.nome_doador)}">${esc(d.nome_doador)}</td>
            <td title="${esc(d.titulo)}">${esc(d.titulo)}</td>
            <td><span class="badge-genero-sm">${esc(d.genero || '—')}</span></td>
            <td>${new Date(d.created_at).toLocaleDateString('pt-BR')}</td>
        </tr>
    `).join('');
}

function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('collapsed');
}

function toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    sidebar.classList.toggle('mobile-open');
    overlay.classList.toggle('active');
    document.body.style.overflow = sidebar.classList.contains('mobile-open') ? 'hidden' : '';
}

function closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('active');
    document.body.style.overflow = '';
}
