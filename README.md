# Sistema Bibliotecário Jorge Amado

Sistema web para a gestão da biblioteca de uma escola: acervo, alunos, doações, empréstimos e devoluções, com avisos automáticos por WhatsApp e e-mail e um totem de autoatendimento para os alunos.

Projeto desenvolvido como Trabalho de Conclusão de Curso por **Andressa, Manuela, Gabriela e Thabata**.

<p align="center"><img src="img/brasao-512.png" width="140" alt="Logo da Biblioteca Jorge Amado"></p>

## Funcionalidades

- **Login com cargos**: Administrador, Bibliotecário e Auxiliar, cada um vendo só as telas que pode usar. Recuperação de senha por link enviado ao e-mail.
- **Dashboard**: totais do acervo, empréstimos ativos e em atraso, gráfico de empréstimos por mês e livros por gênero, relatório em PDF.
- **Livros**: cadastro com exemplares, código interno e etiqueta RFID; gêneros; troca e exclusão de etiquetas.
- **Doações**: registro de livros doados, que entram direto no acervo.
- **Alunos**: cadastro por instituição, série e turma; bloqueio de alunos.
- **Empréstimos**: retirada pelo leitor RFID ou pelo código, devolução, renovação e filtros (em dia, vencem hoje, atrasados, devolvidos).
- **WhatsApp**: confirmação de empréstimo, lembretes antes do prazo e avisos de atraso, enviados automaticamente; o aluno também pode pedir renovação pela conversa.
- **E-mail**: confirmação de empréstimo, devolução e resposta de renovação.
- **Totem**: tela de autoatendimento para o aluno fazer o empréstimo sozinho, com teclado próprio e leitor RFID.
- **Histórico** das ações feitas pelos funcionários e **gestão de usuários**.
- **Guia "Como usar"** dentro do sistema.
- Modo noturno, controle do tamanho do texto, layout para celular e tablet e instalação como aplicativo (PWA).

## Tecnologias

| Parte | Tecnologias |
|---|---|
| Telas | HTML, CSS e JavaScript puros, Chart.js, Bootstrap Icons, fonte Manrope |
| Banco de dados | [Supabase](https://supabase.com) (PostgreSQL), com funções e regras de acesso em SQL |
| WhatsApp | Node.js, Express e [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) |
| E-mail | Google Apps Script (envio pelo Gmail) |
| Hospedagem | Vercel (site e e-mails) ou Railway com Docker (site, e-mails e WhatsApp) |

## Estrutura

```
Fronted sistema/        telas do sistema (uma pasta por tela)
  compartilhado/        visual, tema, permissões e scripts usados por todas as telas
  totem/                totem de autoatendimento
api/                    funções da Vercel para os e-mails
servidor-whatsapp/      servidor Node.js
  whatsapp/             avisos automáticos e renovações pelo WhatsApp
  email/                e-mails e o script do Google Apps Script
  banco-de-dados/       scripts SQL do Supabase
img/                    logo e ícones
```

## Como rodar no computador

1. Instale o [Node.js](https://nodejs.org) 18 ou mais novo.
2. Instale as dependências do servidor:
   ```bash
   cd servidor-whatsapp
   npm install
   ```
3. Inicie o servidor:
   ```bash
   npm start
   ```
4. Abra `http://localhost:3000` no navegador. Para conectar o WhatsApp, entre na tela **WhatsApp** e leia o QR Code com o celular.

O banco de dados fica no Supabase. Para usar um projeto próprio, rode os scripts de `servidor-whatsapp/banco-de-dados` e troque o endereço e a chave pública (anon) do Supabase no início dos arquivos `.js` de cada tela e em `servidor-whatsapp/banco.js`.

### Variáveis de ambiente (e-mail e recuperação de senha)

| Variável | Para que serve |
|---|---|
| `EMAIL_SCRIPT_URL` | endereço do Google Apps Script publicado (`servidor-whatsapp/email/email-apps-script.gs`) |
| `EMAIL_TOKEN` | a mesma senha definida em `TOKEN` no Apps Script |
| `SUPABASE_SERVICE_KEY` | chave service_role do Supabase, usada só pelo "Esqueci a senha" |

## Publicação

- **Vercel**: publica as telas e os e-mails (pasta `api`). O WhatsApp não roda na Vercel, porque precisa de um servidor ligado o tempo todo.
- **Railway**: usa o `Dockerfile` e roda tudo, inclusive o WhatsApp.

## Licença

[MIT](LICENSE)
