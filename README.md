# Super Jarvis

<!-- portfolio-quick-view:start -->
## Visão rápida para recrutadores | Recruiter overview

**Problema:** tarefas repetitivas no computador exigem alternar entre aplicativos, pesquisa, código e ferramentas de assistência.  
**Solução:** assistente pessoal para Windows com interface por texto e voz, integração com ferramentas externas e rotinas de automação.  
**Stack:** Python · SQLite · interfaces web · integração com modelos de IA e ferramentas locais.

**O que demonstra no código**
- Orquestração de ferramentas e múltiplos modos de resposta, incluindo alternativa sem IA.
- Automação com confirmação humana: alterações no sistema, e-mail ou código dependem de aprovação.
- Transcrição de voz local, gerenciamento de credenciais fora do código e empacotamento para Windows.

**Status:** projeto pessoal em evolução; algumas integrações dependem de serviços e credenciais configurados pelo usuário.  
**Veja rapidamente:** [instalação e execução](#instalar-e-rodar) · [plano de evolução](PLANO-SUPER-JARVIS.md).  
**EN:** Python-based Windows assistant for voice/text interaction, AI-tool integration and user-approved automation.

<!-- portfolio-quick-view:end -->


Assistente pessoal para **Windows** que conversa por texto e por voz (em português), abre programas, cuida do PC
e do e-mail, pesquisa na internet, escreve código com o Claude Code e **continua funcionando mesmo sem nenhuma IA**.

- **Cérebros:** Claude (pela sua assinatura, via Claude Code), Gemini e NVIDIA como reserva e um **motor local sem IA** como último recurso.
- **Você no controle:** a IA só *propõe*. Mudar o PC, o e-mail ou o código só acontece depois do seu clique em **Aprovar**.
- **Privacidade:** a transcrição de voz é local; as chaves ficam no Gerenciador de Credenciais do Windows.
- **Leve:** pensada para um notebook comum (8 GB de RAM, sem GPU).

> Projeto pessoal em evolução. O plano original está em [PLANO-SUPER-JARVIS.md](PLANO-SUPER-JARVIS.md).

## Instalar e rodar

**Desenvolvimento.** Requisitos: Python 3.11 e o Claude Code instalado e logado (`claude auth status`).

```bash
python -m venv .venv
.venv\Scripts\activate
python -m pip install -e ".[dev]"
python -m jarvis "Olá, Jarvis"
```

- `python -m jarvis` abre a janela (use `pythonw.exe` para não abrir o console).
- `python -m jarvis --texto` conversa no terminal (digite `sair` para encerrar).
- `python -m jarvis "pergunta"` responde uma vez no terminal.

### Instalador

**Instalar:** baixe o `SuperJarvis-Setup-<versão>.exe` mais novo em [Releases](https://github.com/MayconMeneses/Jarvis/releases/latest) e rode. A versão 0.31.0 tem 678 MB, porque já leva o modelo de voz.
- Instala só para o seu usuário, em `%LOCALAPPDATA%\Programs\SuperJarvis`, sem pedir administrador.
- Cria atalho no menu Iniciar. O atalho na área de trabalho e o "Abrir a Jarvis quando o Windows iniciar" são opcionais.
- Avisa se o Claude Code não estiver instalado (e a janela da Jarvis avisa de novo, com o que muda, se faltar o Claude Code ou o git).
- Desinstale em Configurações > Aplicativos. Suas configurações, chaves e a memória (`%APPDATA%\SuperJarvis\memoria.db`) **são mantidas**.
- A Jarvis só chama você pelo nome depois que você disser "me chame de Ana" (vale no PC e no celular).
- Só uma Jarvis abre por vez. Abrir de novo apenas avisa que ela já está na bandeja.

Dois executáveis na pasta do programa:
- `Jarvis.exe`: janela, bandeja e voz.
- `jarvis-cli.exe`: terminal. Use `jarvis-cli.exe --conectar gmail` e `jarvis-cli.exe --chave gemini` no lugar de `python -m jarvis ...`. Também é o servidor MCP usado pelo Claude.

**O que vai dentro do instalador e o que não vai**
- **Dentro:** o programa e todas as bibliotecas, a memória (SQLite), o painel de dashboards, o modelo "Hey Jarvis" e o **modelo de voz Whisper**. O modelo fica em `<pasta do programa>\modelos` e a Jarvis o usa dali, **sem depender do cache de ninguém**.
- **Para gerar o instalador com o modelo** (funciona offline desde a 1ª abertura, ~0,5 GB maior): `python packaging\baixar_modelo.py` (copia o `small`, o padrão; use `base` para ~145 MB; `--nenhum` para um instalador pequeno) e depois os dois comandos abaixo.
- **Sem o modelo no instalador**, a Jarvis baixa o `small` (~465 MB) uma vez, na primeira abertura, para `%LOCALAPPDATA%\SuperJarvis\modelos`, e mostra o andamento no topo da janela. Sem internet nessa hora, a voz avisa o que fazer (a conversa por texto continua).
- **Fora (não dá para embutir):** o **Claude Code** (usa a sua assinatura e o seu login) e o **git**. A Jarvis os procura ao abrir, inclusive em `~\.local\bin`; se faltarem, mostra na janela o que muda e onde instalar. Sem o Claude Code, usa Gemini/NVIDIA (se houver chave) ou o modo independente.
- **Fora de propósito:** chaves, contas de e-mail e a memória do usuário (`%APPDATA%\SuperJarvis`), que sobrevivem a atualizar e desinstalar.

**Gerar uma nova versão do instalador** (desenvolvimento):

```bash
python -m PyInstaller packaging\jarvis.spec --noconfirm --distpath dist --workpath build
```

```bash
"%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe" packaging\installer.iss
```

## Estrutura do código

Cada arquivo tem **uma responsabilidade e no máximo 300 linhas**; o teste `tests/test_structure.py` garante.

| Pasta | O que tem |
|---|---|
| `jarvis/brains/` | Cérebros (Claude, Gemini e NVIDIA) e o roteador com a regra de uso |
| `jarvis/local/` | Modo independente: comandos e pesquisa na web sem IA |
| `jarvis/ui/` | Janela: `api*.py` (ponte com o JavaScript, um assunto por arquivo), `workers.py`, `window.py` e `web/` (HTML, CSS e JS) |
| `jarvis/mcp_tools/` | Ferramentas que o Claude usa, uma por assunto; `jarvis/mcp_server.py` as registra |
| `jarvis/pc/` | Leitura do PC, ações com aprovação, abrir programas e capturar a tela |
| `jarvis/dev/` | Projetos, fila do Claude Code, revisão de mudanças e sessões |
| `jarvis/mail/`, `jarvis/info/`, `jarvis/voice/` | E-mail; clima, notícias e vagas; voz |
| `jarvis/radar/` | Radar de Notícias: fontes, coleta, pontuação, resumo, roteiro, áudio e agendamento |
| `jarvis/eval/` | Métricas e benchmarks |
| `packaging/` | PyInstaller e Inno Setup |
| `tests/` | Suíte de testes |

## Janela, bandeja e cérebros

- Janela de chat (pywebview) com ícone na bandeja. Fechar a janela só esconde; "Sair" no ícone encerra.
- A conversa guarda as últimas 20 mensagens como contexto.
- Cérebros, em ordem (configurável em `brains`):
  1. **Claude** via `claude -p`, usando a **assinatura** logada no Claude Code. Uma **sessão fica aberta** entre as perguntas (~1,5 s por resposta simples, contra ~11 s abrindo um processo por pergunta) e é aquecida na abertura da Jarvis. Variáveis `ANTHROPIC_*` são removidas antes de chamar o CLI, então nunca é cobrado por API.
  2. **Gemini** (chave gratuita do Google AI Studio).
  3. **NVIDIA NIM** (chave gratuita do build.nvidia.com).
  Se um falhar (limite, rede, sem chave), o próximo responde.

### Chaves do Gemini e da NVIDIA

Crie as chaves nos sites oficiais e guarde-as com o comando abaixo. A chave é digitada sem aparecer na tela e fica no Gerenciador de Credenciais do Windows, nunca em arquivo.

- Gemini: https://aistudio.google.com/apikey
- NVIDIA: https://build.nvidia.com (menu de API keys)

```bash
python -m jarvis --chave gemini
```

```bash
python -m jarvis --chave nvidia
```

## Novidades da versão 0.25

- **HUD central**: o orbe de filamentos fica no meio da janela, com o panorama do dia dentro dele, painéis laterais (telemetria, sessões, e-mails, agentes) e o canal de conversa à direita. Todos os botões ficam no menu **☰** (tecla M), agrupados; **FACE** virou o **Modo foco** (tecla F).
- **Caixas de informação**: clima, oportunidades de emprego e últimas notícias, cada uma com **Ler para mim** (a Jarvis lê em voz alta, com tradução para o português quando o texto vem em outro idioma).
- **Voz melhorada**: leitura mais natural e fala interrompível; o microfone e a voz Piper local seguem funcionando sem internet.
- **Segurança**: conteúdo de e-mail, site e notícia segue sendo tratado como dado de terceiros; ajustes no backend, no celular e na leitura de textos externos.
- **Radar de Notícias** (menu ☰, grupo "Saber e fazer"): boletim diário do seu nicho, com áudio. Detalhes na seção [Radar de Notícias](#radar-de-notícias).

## Novidades das versões 0.21 a 0.23

- **Voz Piper local** (0.21): a voz neural vem dentro do instalador, é copiada na 1ª abertura e fala sem internet.
- **Oficina** (botão ⌨): IDE com sandbox, **Rodar**, **Testar**, **Desfazer** e **✨ Criar com IA**; nada roda sozinho.
- **Orbe reativo à voz**: muda com o estado (ouvindo, pensando, falando) e ganha um halo vermelho/laranja quando algum agente está em erro/atenção. Controle **Efeitos** (completo, suave, desligado).
- **Memória viva com aprovação**: a Jarvis propõe o que guardar e você aprova no cartão; **grafo do Second Brain** na janela ◈ Memória.
- **Uso de IA** (▤): tokens, custo, cota do Claude e orçamento, sem gastar IA para mostrar.
- **Agenda, e-mails e notícias** (▦ Agenda e e-mail): conecta um calendário iCal e uma conta IMAP, **somente leitura**; senhas de app ficam no Gerenciador de Credenciais.
- **Analista de Instagram**: importa posts, gera relatório e compara com a rodada anterior.
- **Painel de agentes** (✦ Agentes): constelação com quem está em dia, parado ou com erro e **Rodar agora** só para ações da lista branca (nunca o estudo autônomo).
- **☀ Bom dia**: resumo do dia (agenda, e-mails que pedem ação, clima e manchetes); a Jarvis também fala.
- **FACE** (◉, tecla F): tela cheia com o orbe grande e painéis com dados reais (vitais, sessões, e-mails, tarefas, status, logs).
- **Temas** (HUD ciano, Âmbar, Esmeralda, Alto contraste) com fundo de aurora; escolha em ⚙ Cérebros.
- **Celular com PC pareado** (opcional): agenda e e-mails do PC, só leitura, mais temas, uso de IA e agentes no próprio celular. Veja [docs/CELULAR-INDEPENDENTE.md](docs/CELULAR-INDEPENDENTE.md).

**Dia a dia, no PC e no celular** (sem IA):

- **Meu dia:** "o que eu tenho para hoje?" junta lembretes, tarefas e agenda.
- **Lembretes:** "me lembre do remédio todo dia às 8h", "meus lembretes", "apagar lembrete 1".
- **Timer e despertador:** "timer de 5 minutos", "me acorda às 7h", "parar o som". Só tocam com a Jarvis aberta.
- **Listas e gastos:** "adiciona leite na lista de compras", "gastei 30 no mercado", "quanto gastei este mês?". Não são enviados a uma IA.
- **Datas e conversões:** "quantos dias faltam para o Natal?", "que horas são em Lisboa?", "10 km em milhas", "dólar hoje" (cotação do Banco Central Europeu, pela internet).

**Comandos de voz e de chat novos** (funcionam também sem IA):

| Diga | O que acontece |
| --- | --- |
| "minha agenda", "agenda de hoje" | compromissos de hoje |
| "próximo compromisso" | o próximo evento |
| "agenda da semana" | compromissos dos próximos dias |
| "meus e-mails", "tem e-mail importante?" | resumo da caixa de entrada e e-mails que pedem ação |
| "notícias de futebol" (qualquer assunto) | manchetes do assunto |
| "bom dia" (ou boa tarde, boa noite) | resumo do dia |
| "quanto gastei", "cota do Claude", "uso de IA" | consumo e custo de IA |
| "analisar instagram", "importar posts", "relatório de instagram" | analista de conteúdo |

## Voz

- Diga **"Hey Jarvis"** (pronúncia em inglês), clique no 🎤 da janela ou use **Falar agora** na bandeja.
- Transcrição **local** com faster-whisper `small` + vocabulário (seu nome, cidade e projetos). Medido com ruído de sala: ~11% de palavras erradas contra ~60% do `base`. Nenhum áudio sai do PC.
- Um **bipe** curto avisa que ela começou a ouvir depois do "Hey Jarvis".
- Resposta falada frase a frase (começa antes de sintetizar tudo) com a voz neural **Francisca** (edge-tts, online e gratuita). Sem internet, usa a voz **Maria** do Windows.
- Código, links e Markdown não são lidos em voz alta; respostas longas são resumidas ("Os detalhes estão na janela").
- **Pausar escuta** na bandeja desliga a palavra de ativação (o 🎤 continua funcionando).
- Configuração em `voz` no `config.json`: `ativa`, `falar_respostas`, `modelo_transcricao`, `voz`, `sensibilidade`.

## Memória, saudação, clima e notícias

- **Ao abrir**, a Jarvis cumprimenta pelo horário, pergunta como você está e diz o clima. Na **primeira abertura do dia** também traz 3 manchetes gerais (G1, BBC Brasil, Agência Brasil) e 3 de tecnologia (Tecnoblog, Canaltech, Olhar Digital), e salva o briefing na memória da Jarvis (nota `Relatórios/...`).
- **Clima** pelo Open-Meteo (grátis, sem chave). Diga "minha cidade é ..." para ela salvar a sua cidade.
- **Memória própria** (sem Obsidian): um único arquivo SQLite, `%APPDATA%\SuperJarvis\memoria.db`, que vai junto da Jarvis (nada para instalar). A Jarvis grava fatos duráveis (uma nota por assunto), o diário, os relatórios, as fichas de projeto, as pesquisas, o caderno de melhorias e o perfil de vagas, e carrega o índice em toda conversa. A busca (`buscar_notas`) ignora acentos e maiúsculas.
  - **Janela "◈ Memória"** (botão no alto): lista, busca, edita, apaga e exporta as notas. O que você editar ou apagar vale na próxima conversa.
  - **Obsidian é opcional.** Na primeira vez que a memória é criada, a Jarvis copia (só lê) as notas de `Jarvis/` do cofre configurado em `obsidian_vault`, sem apagar nada. Para importar de novo: `python -m jarvis --importar-obsidian "C:\caminho\do\cofre"` (só traz o que ainda não existe). Para ver a memória no Obsidian: `python -m jarvis --exportar-memoria "C:\caminho\do\cofre\Jarvis"` ou o botão **Exportar…** (o banco é a fonte da verdade; a cópia sobrescreve notas de mesmo caminho).
  - O caminho do banco pode ser trocado em `memoria_db` no `config.json`. Backup: copie o arquivo `memoria.db`.
  - Mudança de comportamento: a Jarvis não lê mais o resto do seu cofre (só o que foi importado de `Jarvis/`).
- **Lê as suas notas** (somente leitura) para responder sobre seus projetos, por exemplo "o que falta no MeuSistema?".
- **Diário** em `Jarvis/Diário/AAAA-MM-DD.md` com pedidos e ações do dia.
- A Jarvis só escreve dentro da pasta `Jarvis/` do cofre.

## Desempenho do PC

- O Claude consulta ferramentas do PC por um servidor MCP próprio (`python -m jarvis.mcp_server`): visão geral (CPU, RAM, disco, bateria), processos mais pesados, programas de inicialização e uso de disco.
- **Ações só com aprovação:** a IA apenas *propõe* encerrar um processo, limpar temporários ou desativar um programa da inicialização. A proposta aparece como cartão na janela e só é executada quando você clica em **Aprovar**, com nova validação no momento da execução.
- Protegidos: processos essenciais do Windows, a própria Jarvis e a pasta `TEMP\claude` (sessões do Claude Code). Itens de inicialização de todos os usuários exigem administrador e não são alterados.
- Desligar as ferramentas: `"ferramentas_pc": false` no `config.json`.
- As ferramentas do PC funcionam só com o Claude; Gemini e NVIDIA respondem sem elas.

## E-mail (Gmail e Outlook)

- Lê a caixa de entrada do Gmail (API oficial) e do Outlook/Hotmail (Microsoft Graph) com OAuth. Para conectar, siga o guia [docs/CONFIGURAR-EMAIL.md](docs/CONFIGURAR-EMAIL.md).
- Organiza com marcadores (`Jarvis/Financeiro`, `Jarvis: Importante`...) **só após Aprovar**. Nunca apaga, move ou envia.
- Regras fixas no `config.json` + IA para o resto. E-mails que tentam dar ordens à IA viram **Suspeito**.
- Tokens criptografados com DPAPI em `%LOCALAPPDATA%\SuperJarvis\tokens`.

## Vagas de emprego

- Fontes legais e gratuitas: repositórios de vagas da comunidade no GitHub (frontendbr, backend-br, react-brasil) e Remotive (remotas). Cache de 6 h para respeitar os termos da Remotive, que pede no máximo cerca de 4 consultas por dia, link para a vaga e a fonte citada. LinkedIn e outros sites que proíbem robôs não são usados.
- **Perfil** na nota `Perfil Profissional` da memória (criada vazia no primeiro uso): stack, nível, modalidade, cidade, o que evitar e inglês. Edite na janela **Memória** ou diga, por exemplo, "Jarvis, minha stack é Python e React".
- Cada vaga recebe uma **nota de 0 a 100 com os motivos** (stack, nível, remota ou na sua cidade, idioma, recência). Vagas já mostradas não se repetem no briefing.
- O briefing do dia traz até 3 vagas novas. Os links abrem no navegador padrão.
- **A Jarvis nunca se candidata**: ela só mostra a vaga.

## Parceira de desenvolvimento

- Cadastre projetos por voz ou texto: "Jarvis, meu projeto MeuApp fica em C:\...\pasta". Eles ficam em `projetos` no `config.json`.
- **Ficha do projeto**: conte à Jarvis o que é o projeto, a stack, objetivos, decisões e pendências ("Jarvis, anota no MeuApp que decidimos usar Postgres"). Ela grava na nota `Projetos/<projeto>/Sobre` da memória (Descrição substitui; as outras seções acumulam com data; você pode editar a nota na janela **Memória**) e manda essa ficha como contexto em toda análise, plano ou execução do Claude Code.
- **Projeto novo**: "Jarvis, cria um projeto Loja Virtual em C:\...\Projetos". Aparece um cartão; só depois que você aprova ela cria a pasta com `README.md`, roda `git init` (sem commit), cadastra o projeto e abre a ficha. Ela nunca usa uma pasta que já existe. Depois, peça para o Claude Code montar a estrutura (cartão de execução).
- **Esquecer projeto**: tira da lista da Jarvis, sem apagar pasta nem ficha.
- **Estado rápido** (sem IA): branch, arquivos alterados e últimos commits.
- **Analisar** e **planejar**: o Claude Code lê o projeto (somente Read/Glob/Grep, modo `dontAsk`) e responde ou monta um plano com arquivos, passos, riscos e testes.
- **Executar**: o Claude Code pode editar arquivos **só depois que você aprova o cartão**, só em projetos git, sem commit/push e sem Bash irrestrito (apenas `git status`/`git diff`). Ao final, você recebe o `git diff --stat` para revisar.
- As tarefas rodam em segundo plano na janela, uma por vez. Ao terminar, a Jarvis avisa em texto e voz e salva o resultado na memória (notas `Projetos/<projeto>/...`).
- Tudo usa a sua assinatura do Claude (sem chave de API), então conta nos limites do plano Pro.
- **Dashboards de documentos**: clique em 📊 na janela e escolha um arquivo, ou diga "Jarvis, cria um dashboard de C:\...\vendas.xlsx". O painel do **Dashboard Universal** (versão 0.7.1) está **dentro da Jarvis**, em `jarvis/dashboard/painel.html`: não precisa do programa instalado. A Jarvis embute o documento nesse painel e abre no navegador. Aceita CSV, TSV, XLSX, DOCX, PDF (tabelas), JSON, GeoJSON, KML e KMZ, até 50 MB (o `.doc` antigo não). Para atualizar o painel, troque `painel.html` pelo `dist/index.html` de uma versão nova. Tudo roda no PC; o documento não é alterado nem enviado. Os HTMLs ficam em `%LOCALAPPDATA%\SuperJarvis\dashboards`.
- **Monitor de sessões**: a cada 5 s a Jarvis olha as sessões do Claude Code abertas no PC (terminal ou app) e avisa uma vez, em texto e voz, quando uma passa a esperar você: pedido de permissão, pergunta ou turno encerrado. Pergunte "alguma sessão está me esperando?" (ferramenta `sessoes_claude_code`). Só lê `~/.claude/sessions/*.json` e o fim dos `~/.claude/projects/*/*.jsonl`, nunca escreve neles. O formato não é oficial: o que foi confirmado e o que é estimativa está em `jarvis/dev/sessions.py`. Avisos com "talvez" são estimativa (no app desktop, uma ferramenta parada há mais de 60 s pode ser pedido de permissão ou só um comando demorado). Ao abrir a Jarvis, sessões que já estavam só paradas não são anunciadas.

> **Sobre o painel do dashboard:** o arquivo `jarvis/dashboard/painel.html` é um *build* gerado (4 MB, com bibliotecas de terceiros)
> do projeto Dashboard Universal e **não fica no Git**. Sem ele, o recurso avisa que o painel não foi encontrado e o resto da
> Jarvis funciona normalmente. Para ativar, copie o `dist/index.html` gerado pelo `npm run build` do Dashboard Universal para esse caminho.

## Programação: linguagens, lógica, sistemas e evolução

A Jarvis tem uma base própria de conhecimento de programação, **curada à mão, offline e sem IA**. Ela funciona nos dois modos (com ou sem IA). Com o Claude ligado, as mesmas ferramentas (MCP) servem de guia para o Claude Code. **Limite honesto:** isto não é conhecimento ilimitado. Ela resolve com certeza o que está na base e ensina o método para o resto; sistemas sob medida, além dos modelos prontos, continuam sendo feitos pelo Claude Code (a Jarvis propõe e você aprova).

**1. Tecnologias** (`jarvis/dev/conhecimento/`): 42 linguagens, frameworks, bancos e stacks de **front end, back end, full stack e mobile** (JavaScript, TypeScript, Python, Java, C#, PHP, Go, SQL, React, Vue, Angular, Next.js, Node, Express, FastAPI, Django, Spring, Laravel, PostgreSQL, MongoDB, MERN...). Para cada uma: o que é, usos, pontos fortes e fracos, quando escolher e como começar.
- "o que é React?", "compare Django e FastAPI", "Python ou Node?", "quais linguagens para back end?"
- "qual stack para uma loja virtual?": recomenda front, back e banco para 9 tipos de sistema, com o porquê e alternativas.

**2. Sistemas prontos para rodar** (`jarvis/dev/modelos/`): "crie um sistema chamado Loja com FastAPI e React em C:\Projetos". Combinações de back-end **FastAPI** ou **Express** com front-end **React (Vite)** ou **HTML/CSS/JS**, ou cada peça sozinha. Cada projeto traz exemplo de CRUD com testes, README (instalar, rodar, testar) e `.gitignore`.
- **Só depois do seu "Aprovar" no cartão**: a Jarvis só propõe. Nunca usa uma pasta que já existe, faz `git init` sem commit e anota a stack na ficha do projeto.
- Os quatro modelos foram **executados de verdade** na criação: `pytest` do FastAPI, `node --test` do Express, verificação do JavaScript do front HTML e `vite build` do React.

**3. Lógica de programação** (`jarvis/dev/logica/`): 28 conceitos (variáveis, condicionais, laços, funções, recursão, listas, dicionários, pilha, fila, árvores, grafos, ordenação, busca, Big-O, POO, testes, depuração, banco de dados, APIs, git, segurança, arquitetura...) e **15 algoritmos clássicos** (fatorial, Fibonacci, primo, MDC, palíndromo, inverter, maior elemento, média, busca linear e binária, bolha, quicksort, contar palavras, FizzBuzz, decimal→binário) com ideia, pseudocódigo, complexidade e código em **Python, JavaScript, Go, Java e C#**.
- "explique recursão", "qual a diferença entre pilha e fila", "busca binária em Java", "como resolver um problema de programação?" (roteiro de 9 passos).
- Python, JavaScript e Go são **executados nos testes** contra casos de entrada e saída. Java e C# seguem a mesma lógica, mas **não são compilados aqui** (a resposta avisa).

**3b. Engenharia, arquitetura, sistemas e UI/UX** (`jarvis/dev/engenharia/`, `jarvis/dev/ux/`, `jarvis/dev/saber.py`): 29 tópicos (engenharia de software, requisitos, ágil, revisão de código, dívida técnica, DevOps, observabilidade, segurança OWASP, camadas, hexagonal, microsserviços, eventos, DDD, SOLID, APIs, escalabilidade, cache, sistemas distribuídos, contêineres, 12-factor) e 14 de UX (Nielsen, hierarquia, tipografia, cor, WCAG, formulários, estados, microcopy, responsividade, navegação, design system, pesquisa, animação), **8 padrões de projeto** com código testado em Python e JavaScript, ferramentas de design (contraste WCAG, paleta, escala tipográfica, tokens CSS) e geradores de texto (tabela SQL, ADR, história de usuário, OpenAPI, CI, Dockerfile, .editorconfig). Perguntas: "explique SOLID", "mostre o padrão Observer em JavaScript", "contraste #767676 sobre #ffffff", "crie uma tabela clientes com nome texto, idade inteiro". Ferramentas MCP: `explicar_topico_de_engenharia`, `listar_o_que_a_jarvis_sabe`, `avaliar_contraste`, `gerar_tokens_de_design`, `gerar_artefato`. A avaliação de projetos ganhou checagens de arquitetura (ciclos de importação) e de CSS.

**4. Habilidades que evoluem** (`jarvis/dev/habilidades/`): 23 habilidades de um bom programador (lógica, linguagens, estruturas, testes, depuração, código limpo, segurança, bancos, APIs, arquitetura, versionamento, automação, desempenho, logs, acessibilidade, documentação, organização, aprendizado contínuo), cada uma com três níveis, práticas, o que estudar e um treino.
- **"avalie o projeto X"** (ou "avalie o seu código", ou `avalie C:\pasta`): avalia, **só lendo**, 9 aspectos (testes, documentação, versionamento, segurança, código limpo, automação, logs, acessibilidade, organização), dá nota de 0 a 100 por aspecto, mostra o que achou e o que melhorar, e **compara com a avaliação anterior** para mostrar a evolução. O histórico fica na memória (`Habilidades/Avaliações/<projeto>`). São heurísticas, não um veredito.
- **Evolução da própria Jarvis**: ao avaliar o código dela, as melhorias entram no **caderno de melhorias**; "Jarvis, melhore-se" propõe a próxima (com seu aprovo e a verificação por testes). Depois, avaliar de novo mostra se a nota subiu.
- **"o que devo estudar?"** indica a habilidade mais fraca da última avaliação; quando tudo que dá para medir está ótimo, passa a sugerir as que não se medem, em rodízio. **"treino da semana"** dá uma habilidade por semana, nas 23. Também: "checklist de segurança", "plano de evolução em testes", "quais habilidades de programador?".

Ferramentas MCP para o Claude: `consultar_tecnologia`, `listar_tecnologias`, `comparar_tecnologias`, `recomendar_stack`, `modelos_de_projeto`, `propor_criar_projeto(modelo=...)`, `explicar_conceito`, `exemplo_de_algoritmo`, `como_resolver_problema`, `listar_conceitos_e_algoritmos`, `habilidades_de_programador`, `avaliar_projeto`, `proxima_habilidade`, `treino_da_semana`, `checklist_de_revisao` e `plano_de_evolucao`.

**5. Cérebro generativo local** (`jarvis/llm/`): um modelo de linguagem pequeno (Qwen2.5 Coder 1,5B, ou Qwen2.5 3B) rodando no próprio PC pelo llama.cpp, **sem API, sem chave e sem nuvem**. Diga "instalar cérebro local": a Jarvis monta um cartão com o que será baixado (motor ≈ 20 MB do GitHub oficial do llama.cpp e modelo ≈ 1,1 GB do Hugging Face) e só baixa depois que você aprova. Ligado, ele conversa livremente (o motor próprio continua cuidando de comandos, memória, projetos e pesquisa) e **cria sistemas pensando**: "crie com a IA local um sistema chamado Agenda em C:\Projetos: uma agenda de contatos em Python com testes". Ele planeja os arquivos, escreve um por vez, compila o Python, lê o JSON e checa o JavaScript (se falhar, o erro volta ao modelo para corrigir) e termina num **cartão com a lista de arquivos para você aprovar**; nada é gravado antes. O conhecimento curado (engenharia, UX, padrões, algoritmos, tecnologias) e a memória entram no prompt para ajudar o modelo pequeno a acertar mais. O modelo só fica na memória enquanto é usado (desliga após 5 minutos parado). Quem já usa Ollama ou LM Studio pode apontar `llm_endpoint` para ele. **Limite honesto:** em CPU, modelos desse tamanho são lentos (de 5 a 10 palavras por segundo; um sistema pequeno leva de 10 a 40 minutos) e bem menos capazes que o Claude: sirva-se deles para rascunhos e tarefas pequenas e revise sempre o código. Para levar o cérebro dentro do instalador: `python packaging/baixar_cerebro.py` antes de gerar o instalador. Ferramentas MCP: `estado_do_cerebro_local`, `propor_instalar_cerebro_local`.

**6. Mais independente, esperta e espontânea:**
- **O modelo escolhe pelo aparelho** (`jarvis/llm/perfil.py`): 1,5B até 8 GB de memória, 3B a partir de 12 GB, 7B a partir de 28 GB. "instalar cérebro local" já escolhe o certo; "7b" ou "maior" força outro.
- **O modelo usa as habilidades da Jarvis** (`jarvis/llm/ferramentas.py`): o modelo de 1,5B recebe os dados reais prontos (clima, memória, PC, projetos...) antes de redigir; os de 3B para cima podem pedir `[[jarvis: ...]]` (só leitura, lista permitida, até 3 passos).
- **Iniciativa própria** (`jarvis/proativo/`): bom dia (se a janela já estiver aberta e ainda não houve saudação), treino da semana às segundas, aviso de memória alta e projeto parado há mais de 14 dias. Cada aviso vem uma vez; fala só se `proativo_voz` estiver ligado e nunca entre 22h e 7h.
- **Aprender** (`jarvis/aprender.py`): "aprenda sobre X" pesquisa na internet e guarda o resumo, com as fontes e o aviso "não verificado", como nota `Aprendizado/X`; depois ela consulta essa nota ao explicar X.
- **Régua do modelo** (`jarvis/llm/avaliar.py`): "avalie o cérebro local" roda 6 tarefas de código com testes escondidos num processo separado, dá a nota e compara com a vez anterior do mesmo modelo, para provar cada melhoria (e escolher entre 1,5B e 3B com números).
- **Jarvis no celular** (`jarvis/mobile/`, guia em `docs/CELULAR.md`): app web instalável no iPhone/Android, pareado por código, que conversa com a Jarvis do PC; ações que mudam o PC continuam sendo aprovadas na janela do PC.

**7. Jarvis independente no celular** (`movel/`, guia em `docs/CELULAR-INDEPENDENTE.md`): um app web instalável (PWA), em JavaScript puro, que roda **só no celular** (iPhone, Android), sem falar com o PC: memória própria (IndexedDB), a mesma base de conhecimento do PC, motor de regras, pesquisa e "aprenda sobre" pela Wikipédia, avisos ao abrir e, opcionalmente, um **cérebro de IA dentro do aparelho** (WebLLM + WebGPU; baixa uma vez, com a sua confirmação). Publica-se no GitHub Pages por um fluxo manual (`.github/workflows/pages.yml`) que você aciona quando quiser.

**8. Mais ferramentas de programador no PC:** 9 **estruturas de dados** com código testado em Python e JavaScript (pilha, fila, lista ligada, tabela hash, árvore de busca, heap, grafo BFS/DFS, trie, union-find); **revisão de código e de diffs** ("revise este diff" + o diff colado: execução dinâmica, SQL montado com texto, shell perigoso, segredos, exceções engolidas, código sem teste...; só lê, nunca executa); e **cópia segura da memória** (◈ Memória → senha → Cópia segura): AES-256-GCM com PBKDF2, no mesmo formato do celular, então o arquivo abre nos dois.

**9. Oficina, aprendizado autônomo e leque de modelos:**
- **Oficina** (`jarvis/oficina/`, botão ⌨ Oficina): um IDE dentro da Jarvis. Editor com arquivos e projetos, **Rodar** e **Testar** em um **sandbox** (processo separado, pasta temporária, 10 s, 512 MB e no máximo 8 processos no Windows, ambiente limpo sem as suas chaves), **Desfazer** com histórico de versões e **✨ Criar com IA** (qualquer cérebro do roteador): ela planeja, escreve, roda os testes no sandbox, corrige e mostra o resultado. Nada roda sozinho. Limite honesto: o sandbox evita acidentes (laço infinito, memória estourada), mas **não bloqueia a rede nem protege de código malicioso feito de propósito**: revise antes de rodar.
- **Aprender sozinha** (`jarvis/autonomo/`, desligado por padrão; ⚙ Cérebros): com o PC parado há 10 minutos, a Jarvis pesquisa na internet os assuntos que você mais pergunta (até 3 por dia; os que ela não conhece primeiro), guarda notas "Aprendizado/Autônomo/…" com fontes e o aviso "não verificado" e te conta. "O que você aprendeu" mostra; aos domingos ela avalia o cérebro local e registra a nota. Só lê; os assuntos vêm só do que você conversou.
- **NVIDIA com o leque inteiro:** a Jarvis usa **todos** os modelos de conversa que a sua chave enxerga, na ordem do último que funcionou, e **ignora por 3 dias os que a NVIDIA encerrou** (HTTP 404/410); se o leque acaba, relê o catálogo. Configurações antigas se curam sozinhas.
- **Celular com suas chaves:** Gemini direto; NVIDIA e Brave por um proxy seu grátis (veja `docs/CELULAR-INDEPENDENTE.md`).

## Anexos (ler, analisar e criar arquivos)

- Clique no **clipe** ou **arraste arquivos** para a janela: texto e código, PDF, Word (.docx), Excel (.xlsx) e imagens (até 25 MB).
- A Jarvis lê cada anexo pela ferramenta `ler_anexo`. As imagens são **vistas** pelo Claude, o que serve para prints de erro, telas e diagramas.
- Para criar ou melhorar algo, ela salva o resultado com `salvar_arquivo` em `Documentos\Jarvis`, **sem nunca sobrescrever** (cria "nome (2)").
- As cópias dos anexos ficam em `%LOCALAPPDATA%\SuperJarvis\anexos` por 30 dias. O arquivo original não é alterado.

## Pesquisa na internet e criação de documentos

- **Pesquisa em níveis** (pela sua assinatura do Claude, sem custo extra):

  | Nível | Sites | Onde roda |
  |---|---|---|
  | **simples** | ~3 | Na própria conversa, em segundos |
  | **média** | ~15 | Em segundo plano, alguns minutos |
  | **difícil** | ~35 | Em segundo plano |
  | **extra difícil** | 50 ou mais | Em segundo plano, gasta bastante do limite |

  - A Jarvis escolhe o nível sozinha, ou use o que você pedir ("Jarvis, pesquisa difícil sobre...").
  - O relatório traz a resposta direta, as categorias, as opções com prós e contras, as divergências entre as fontes e a lista de fontes. Ele é salvo na memória da Jarvis (notas `Pesquisas/...`).
  - As pesquisas em segundo plano rodam isoladas: só buscam e leem sites, sem acesso às ferramentas do PC.
  - Medido: uma pesquisa média citou 31 sites em 2,7 min.
- **Criar documentos** em `Documentos\Jarvis`, sem sobrescrever:
  - **Word** e **PDF**, a partir de Markdown (títulos, listas, tabelas, negrito);
  - **Excel**, com números e fórmulas;
  - **PowerPoint**, com capa, tópicos e notas.

## Abrir coisas, revisar mudanças, olhar a tela e cérebros

- **Abrir por voz ou texto**: programas do Menu Iniciar (WhatsApp, VS Code, Obsidian, calculadora...), sites (só `http(s)`), pastas (Documentos, Downloads, Área de Trabalho...) e projetos cadastrados (VS Code e, se você pedir, o Terminal).
- **Revisão das mudanças do Claude Code**: depois de uma execução aprovada, aparece um cartão com os arquivos e o diff colorido e os botões **Manter** e **Desfazer**. O Desfazer devolve cada arquivo ao estado de antes da execução, **inclusive as suas alterações que ainda não estavam em commit**.
- **"Olha minha tela"**: a Jarvis tira um print de todos os monitores, sem a própria janela, e o Claude analisa. Só é usado quando você pede.
- **⚙ Cérebros**: cadastre a chave grátis do Gemini (ou da NVIDIA). A Jarvis testa a chave antes de guardar, no cofre do Windows, e escolhe sozinha o modelo Flash disponível.
  - **Só como reserva**: o Gemini entra quando o limite do Claude acaba.
  - **Perguntas simples**: conversa rápida vai para o Gemini e economiza o limite do Claude. Tudo que usa ferramentas continua no Claude.
  - Em qualquer modo, diga **"Gemini, ..."** ou **"pergunte ao Gemini ..."**.

## Modo independente (sem IA)

A Jarvis **não para quando o limite do Claude acaba**. Um motor próprio, sem IA generativa, fica sempre como o último cérebro.

**Só a inteligência da Jarvis (sem nenhuma IA).** No painel **⚙ Cérebros**, marque "Só a inteligência da Jarvis (sem nenhuma IA)": a partir do próximo pedido nada chama Claude, Gemini ou NVIDIA, não abre a sessão do Claude (poupa RAM) e não precisa de chave, assinatura nem limite. Desmarque e eles voltam a ajudar. (No `config.json`: `somente_independente`.) Além dos comandos abaixo, o motor próprio entende:
- **memória**: "lembre que eu prefiro vagas remotas", "o que você sabe sobre mim?", "busque na memória sobre ...";
- **perfil e projetos**: "meu nível é pleno", "minha stack é Python e React", "minha cidade é Fortaleza", "quero evitar PHP", "meus projetos", "anota no projeto Loja que decidimos usar Postgres", "ficha do projeto Loja";
- **dashboards**: "crie um dashboard de C:\pasta\vendas.xlsx";
- **sessões do Claude Code**: "alguma sessão está me esperando?".
- **programação**: consultar, comparar e recomendar tecnologias, criar sistemas prontos, explicar lógica e algoritmos e avaliar projetos (seção "Programação" acima).

Sem IA ela não conversa livremente, não escreve textos novos, não classifica e-mails, não analisa imagens nem executa tarefas de código (isso continua com o Claude). O reconhecimento de voz ("Hey Jarvis" e transcrição) usa modelos pequenos que rodam no seu PC, sem API; não é o "cérebro".

- **Comandos diretos** são atendidos na hora, sem gastar limite de nenhuma IA: abrir programas, sites, pastas e projetos; estado do PC e programas pesados; clima; notícias; vagas; hora e data.
- **Pesquisa na internet sem IA** usando fontes oficiais:
  - a Wikipedia (pt/en), com checagem de relevância;
  - a API oficial do DuckDuckGo;
  - opcionalmente, a **Brave Search API**, um buscador (não é IA), gratuito até cerca de 2.000 buscas por mês, cadastrado no painel ⚙.

  A resposta é um **resumo extrativo**: só frases que estão nos sites, cada uma com a fonte [n]. Nada é inventado.
- **Respeito aos sites:** User-Agent identificado, cache de 1 dia e intervalo entre pedidos. Não raspa buscadores nem contorna a verificação anti-robô.
- **Limites honestos:** sem IA, ela não conversa livremente, não escreve textos novos e não analisa imagens. Para isso continuam o Claude, o Gemini e a NVIDIA.

## Avaliação de qualidade (métricas e benchmarks)

```bash
python -m jarvis.eval
```

```bash
python -m jarvis.eval --ias claude,local --juiz gemini
```

O primeiro roda os benchmarks sem gastar IA. O segundo também avalia as respostas dos cérebros (gasta limite). O relatório fica na memória da Jarvis (nota `Avaliações/...`).

- **Métricas:**
  - **BLEU** (tradução) e **ROUGE-1/2/L** (sumarização, com precisão, recall e F1).
  - **METEOR**, com radicais em português; sem o dicionário de sinônimos do WordNet, que só existe em inglês.
  - **BERTScore**, com o MiniLM multilíngue de 112 MB. Os valores não são comparáveis aos publicados com o RoBERTa-large.
  - **Precisão, recall e F1** por intenção (macro e micro) e matriz de confusão.
- **BLEURT** não roda neste PC (TensorFlow e modelo de 2 GB ou mais). O substituto é o **juiz por rubrica** (`--juiz`), de preferência um cérebro diferente do avaliado, para não favorecer a si mesmo.
- **Critérios em toda resposta**, de 0 a 10, mostrados na janela (passe o mouse sobre "qualidade"): coerência, clareza, relevância, fidelidade (quando há fontes) e fluidez. São heurísticas de **forma**: não dizem se a resposta está correta.
- **Benchmarks:**
  - comandos com conjunto de **ajuste** e de **validação** separados; o relatório aponta overfitting quando a diferença passa de 5%;
  - **robustez** (sem acentos, maiúsculas, erro de digitação, "por favor", ruído);
  - resumos contra o baseline **Lead-2**;
  - respostas por cérebro, com latência.
- **Resultados de 15/10/2026:**
  - comandos: 100% no ajuste e **94,7% na validação**;
  - robustez: 93,5% com erro de digitação;
  - resumo extrativo: ROUGE-L 0,35, **abaixo** do Lead-2 (0,43);
  - Claude: BERTScore 0,91 e juiz 9,7/10.

## Radar de Notícias

Boletim diário do **seu nicho**, sem chave de API e sem mensalidade. Funciona sem IA; a IA (opcional) só melhora o texto.

- **Comece:** `radar nicho inteligência artificial na saúde` (ou o painel **📰 Radar**), depois `radar` para gerar agora e `radar ligar` para agendar (padrão 07:00, dias úteis, enquanto a Jarvis estiver aberta; se estava fechada, roda ao abrir e avisa "boletim atrasado").
- **Comandos:** `radar`, `radar texto`, `ouvir radar`, `parar radar`, `abrir radar`, `radar fontes`, `radar +fonte <endereço>`, `radar -fonte <nome>`, `radar busca <tema>`, `radar semana`, `radar arquivo <termo>`, `radar status`, `radar hora 7:30`.
- **Fontes:** RSS/Atom. Você joga um endereço, ela acha o feed, confere (XML válido, item nos últimos 7 dias, título/link/data) e dá a nota; credibilidade que não dá para medir fica marcada como "palpite". Catálogo curado de partida; Google News, Bing e Reddit ficam de fora por padrão.
- **Do feed ao boletim:** pontuação 0–100 com os motivos (relevância, fonte, ineditismo, impacto, frescor, −30 clickbait), deduplicação por link e título ("também em"), 5 principais + 2 de radar, dois por fonte no máximo. Os melhores itens têm a página lida (respeitando `robots.txt`); o resto fica só no RSS, e o boletim diz qual é qual.
- **Sem IA:** título limpo, lead e frases com número/data do próprio texto (no máximo 3 por item), rótulos honestos (`[opinião]`, `[possível paywall]`, `[não classificado]`). Manchete própria, jargão, ângulo e conexões só existem com IA e são omitidos, nunca inventados. Com IA, todo número e nome do texto gerado precisa existir na fonte, senão o item volta ao resumo extrativo.
- **Áudio:** roteiro feito para o ouvido (números por extenso, siglas, "Segundo o veículo…"), até 900 palavras, voz local (Piper) ou a do Windows, salvo em `.wav`; **nunca toca sozinho**.
- **Onde ficam:** boletins em `Documentos\Jarvis\Radar\AAAA-MM-DD\` (`boletim.md`, `boletim.html`, `roteiro-audio.txt`, `boletim.wav`) e uma nota `Radar/AAAA-MM-DD` na memória; fontes e histórico em `%LOCALAPPDATA%\SuperJarvis\radar.db`. Áudios com mais de 30 dias são apagados; o texto fica.
- **Segurança:** notícia é dado de terceiros. Só `http(s)` e nada de rede interna (SSRF, inclusive em redirecionamentos); HTML escapado e sem JavaScript; texto que tenta dar ordens à IA (inclusive com caracteres invisíveis, homóglifos ou letras separadas) é marcado ⚠ e não vai à IA. A IA do Radar roda em chamada própria, **sem ferramentas**; as ferramentas do MCP do Radar são só de leitura.

## Autoaperfeiçoamento

- **Caderno de melhorias** na nota `Melhorias` da memória: um checklist que você também edita na janela **Memória**. Ideias entram sozinhas quando um pedido não é entendido, quando uma resposta tira nota baixa ou quando nenhum cérebro responde. Também dá para dizer "anota uma melhoria: ...".
- **"Jarvis, melhore-se"**: o Claude Code altera o código da própria Jarvis para implementar **uma** melhoria, só depois que você aprova o cartão. Vale para a cópia de desenvolvimento; a versão instalada não altera o próprio código.
- Depois de **Manter**, a Jarvis roda sozinha os **testes e o benchmark** e compara com a última versão aprovada. Se algo piorar, oferece **Desfazer mudanças**; se estiver tudo certo, oferece **Reiniciar agora**.
- A verificação roda numa **cópia limpa** do código (só o que o Git conhece), grava um **registro JSON** por execução em `%LOCALAPPDATA%\SuperJarvis\verificacoes\` e termina em `PASS`, `FAIL` ou `BLOCKED`: só `PASS` aprova; benchmark que não rodou ou testes que estouraram o tempo ficam `BLOCKED`, nunca aprovados. Ataques críticos de injeção (`python -m jarvis.eval`, seção 5) reprovam mesmo com a média boa.
- Para IA: `python -m jarvis.eval --ias claude,gemini --tentativas 3` mede `pass@1` e a consistência nas 3 tentativas.
- Em todos os casos a melhoria passa pela revisão do diff, e a Jarvis nunca faz commit sozinha.

## Onde ficam as coisas

| O quê | Onde |
|---|---|
| Configuração | `%APPDATA%\SuperJarvis\config.json` (criada na primeira execução) |
| Logs | `%LOCALAPPDATA%\SuperJarvis\logs\jarvis.log` |
| Pasta de trabalho do Claude | `%LOCALAPPDATA%\SuperJarvis\claude-workspace` (vazia, evita carregar configurações de outros projetos) |

## Testes

```bash
python -m pip install -e ".[dev]"
python -m pytest                      # programa do PC
node --test movel/testes/*.test.mjs   # app do celular
```

O GitHub roda os dois a cada envio ao `main` e em cada pull request (`.github/workflows/testes.yml`).
