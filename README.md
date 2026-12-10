# GitCosmos

Um cliente Git local para gerenciar repositórios independentes em um workspace unificado.

Os nomes de exibição definidos no sidebar também aparecem nas telas do workspace e no acompanhamento das operações. As configurações de repositório/workspace oferecem cards de renomeação. No workspace, operações e painéis de alterações iniciam recolhidos; cada repositório expandido mantém seu próprio diff e formulário de commit, com mensagem/descrição compartilhadas ou individuais nos lotes. Os painéis e as trilhas paralelas têm redimensionamento preservado por workspace/repositório. Os cenários principais foram conferidos no Chrome headless; os complementos estão no [checklist do workspace](docs/workspace-unified-operations.md#checklist-manual).

No workspace, **Fetch Todos, Pull Todos, Push Todos e Checkout Todos** ficam no cabeçalho das três abas. A seta de Fetch mantém **Atualizar somente estado local**; com seleção, também oferece **Fetch selecionados**. As setas de Pull, Push e Checkout aparecem quando há seleção, com as opções **Pull selecionados**, **Push selecionados** e **Checkout selecionados**. Os botões principais têm dimensões iguais. A revisão/resultados também pode ser reaberta no cabeçalho; repositórios sem alterações ou com erro na revisão são informados e ignorados na submissão, que inclui somente as entradas prontas.

O botão **Histórico de operações**, nas ações de revisão do workspace, abre o mesmo painel global de Operações, sem criar uma lista adicional na página. Esse painel é redimensionável pelo divisor superior: arrastar para cima aumenta sua altura. O botão ao lado de fechar abre a mesma lista em um dialog Cosmic Extended e fecha o painel inferior. A altura é preservada por workspace; fechar a visualização mantém as operações em andamento.

O histórico do workspace oferece as visualizações **Unificado**, **Paralelo** e **Agrupado**, com identificação persistida dos commits em lote do GitCosmos e indicação separada de lotes inferidos. A inferência exige o mesmo autor, identificado por e-mail de autoria não vazio, em repositórios diferentes. Em **Configurações → Identificação de commits em lote**, dois sliders ajustam a janela temporal (0–60 minutos) e a similaridade das mensagens (0–100%); os padrões são 5 minutos e 80%. O índice local inclui commits históricos, reutiliza checkpoints nas atualizações e reavalia a composição ao adicionar/remover repositórios. Detalhes e limites: [histórico e operações do workspace](docs/workspace-unified-operations.md#visualizações-e-identificação-dos-lotes). Os resultados funcionais e complementos pendentes estão no mesmo guia.

Na página do repositório, **Stash** (entre **Push** e **Console**) abre os stashes recentes e a opção **Salvar Snapshot**. Selecionar um stash abre sua posição no histórico. O Snapshot salva as alterações em um stash nativo sem remover os arquivos locais nem alterar seu Stage atual. A mensagem é opcional; **Incluir arquivos novos no Snapshot** prepara arquivos não rastreados somente no índice temporário usado para essa cópia. Sem essa opção, arquivos não rastreados são ignorados. Conflitos e alterações em submódulos devem ser resolvidos antes da criação. O fluxo existente de **Salvar stash** nos menus de arquivos continua retirando as alterações selecionadas da pasta de trabalho.

As Milestones 1, 2, 3, 4 e 5 foram concluídas e validadas. A Milestone 6 — Operações coletivas está implementada, com os cenários manuais concluídos em dois repositórios de teste; a validação unitária das correções finais permanece pendente. O [roadmap abaixo](#roadmap) consolida as implementações e pendências.

## Roadmap

Estado consolidado em **10/12/2026**. Itens marcados representam funcionalidades implementadas; a aprovação dos testes de cada incremento é registrada separadamente. Não há prazo de entrega fixado.

**Milestone 7 — Execução e observabilidade concluída, com validação funcional, testes e cobertura mínima de 95% aprovados.** O backend foi aprovado em 1.314 testes, com cobertura de 99,05% de linhas e 95,40% de branches; o aceite final dos testes e da cobertura do frontend foi confirmado pelo usuário em 09/12/2026. Os cenários funcionais foram executados somente em GitCosmosTest1/GitCosmosTest2, no workspace de testes. Evidências e limites: [guia de validação](docs/operations-and-observability.md#resultado-da-validação-no-chrome). A **Milestone 7.5 está concluída e validada**, com testes e cobertura das correções finais aprovados pelo usuário em 10/12/2026 e cenários funcionais conferidos no Chrome headless, incluindo recuperação após reinício e perfil alternativo diante de recusa em servidor Git local. A aprovação final foi registrada sem nova execução de suítes pelo agente nem alteração dos limites; consulte o [resultado e checklist](docs/workspace-unified-operations.md). A Milestone 6.5 foi concluída e validada conforme confirmação do usuário em 08/12/2026.

Sequência restante: **8 → 9 → 10 → 11**. A Milestone 8 reúne a central de configurações, preferências e navegação; a 9, operações Git avançadas; a 10, estatísticas e exploração visual; e a 11, distribuição v0.1.0. Contas e SSH foram antecipados para a 6.5, já validada. O login por navegador do GitHub.com usa Device Flow com registro próprio do GitCosmos; OAuth para Azure DevOps e outros provedores permanece futuro. Tokens pessoais/API tokens e perfis SSH continuam disponíveis.

### Milestone 1 — Fundação (validada)

- [x] Repositório GitHub, licença MIT e monorepo com backend e frontend.
- [x] .NET 10 e Clean Architecture com API, Application, Domain e Infrastructure.
- [x] Controllers, services, use cases, repositórios, paginação e CustomResponse.
- [x] Exceptions e middlewares globais de erros, idioma e logs de requisição.
- [x] Vue 3, TypeScript, Vite, Pinia, Vue Router e PrimeVue com frontend componentizado.
- [x] SQLite, EF Core e migrations aplicadas no início da API.
- [x] Português (pt-BR), espanhol e inglês no backend/frontend, incluindo erros.
- [x] OpenAPI e Scalar.
- [x] Testes unitários, coleta de cobertura e gates mínimos de 95% de linhas e branches.
- [x] CI e scripts de build, execução e testes manuais.
- [x] Temas Cosmic Dark/Light, identidade visual e preferências de tema/idioma no navegador.
- [x] Debug do frontend pelo Visual Studio Code e execução integrada pela API.

### Milestone 2 — Workspaces (validada)

- [x] Criar, listar, renomear e excluir workspaces persistidos.
- [x] Opção explícita ao excluir workspace para remover também seus repositórios do cadastro global, com lista dos outros workspaces afetados e preservação dos arquivos no computador.
- [x] Adicionar repositórios locais e validar caminhos/raízes Git.
- [x] Compartilhar o mesmo repositório entre workspaces sem duplicar seu cadastro.
- [x] Remover vínculos sem apagar os arquivos do repositório.
- [x] Selecionar pastas pelo diálogo nativo do Windows.
- [x] Detectar automaticamente repositórios nas subpastas do primeiro nível.
- [x] Clonar por URL com seleção da pasta pai e prévia do destino (antecipado da Milestone 4).
- [x] Catálogo global e gerenciamento de repositórios sem workspace.
- [x] Remover o cadastro do repositório do GitCosmos e seus vínculos, preservando os arquivos locais.

**Remover repositório do GitCosmos** está disponível no menu de contexto do repositório e na seção **Cadastro do repositório** das suas configurações. O dialog lista os workspaces vinculados que serão afetados antes da confirmação. Após confirmação, remove o cadastro, os vínculos de todos os workspaces e a configuração de perfil específica desse cadastro; os perfis cadastrados continuam disponíveis. A pasta local, `.git`, arquivos e histórico Git são preservados. O mesmo caminho pode ser adicionado novamente. **Remover repositório do workspace** continua retirando somente o vínculo daquele workspace.

### Milestone 3 — Dashboard, histórico e diferenças (validada)

- [x] Detectar branch atual, remotes, alterações locais e commits ahead/behind.
- [x] Mission Control, dashboard de workspace, indicadores e listas/cards de repositórios.
- [x] Busca, filtros, favoritos, ordenação e seleção de repositórios.
- [x] Explorer com workspaces/repositórios expansíveis, branches, remotes, tags, stashes e submódulos.
- [x] Busca unificada dos recursos do repositório e busca de repositórios no workspace.
- [x] Histórico com grafo colorido, referências, autor/avatar, SHA e data/hora.
- [x] Filtrar histórico por branch e pesquisar commits por mensagem ou SHA.
- [x] Selecionar a ponta de branches e stashes no histórico sem alterar o filtro aplicado.
- [x] Expandir/recolher commits internos de merges e visualizar stashes sem seus commits auxiliares.
- [x] Abas Commit, Changes e File Tree com arquivos do snapshot selecionado.
- [x] Diffs de arquivos locais e de commits, com numeração e indicadores de adição/modificação/remoção.
- [x] Histórico de arquivos, acompanhamento de renomeações e blame/linha do tempo.
- [x] Menus de arquivos para cópia, exportação, abertura, diff externo e restauração protegida.
- [x] Painéis redimensionáveis com dimensões salvas no navegador.
- [x] Menus de contexto, aliases e cores de repositórios/workspaces.
- [x] Atualização híbrida por mudanças locais e verificação de segurança, preservando a interface quando nada mudou.
- [x] Validação mais recente do backend: 883 testes aprovados, 98,94% de linhas e 95,16% de branches.
- [x] Validação do frontend: 1.117 testes aprovados, 99,95% de linhas e 98,18% de branches, com todos os arquivos atendendo aos limites configurados.

### Milestone 4 — Fluxo básico de um repositório (validada)

- [x] Abrir/adicionar repositório existente e clonar repositório remoto.
- [x] Inicializar um novo repositório Git pela interface.
- [x] Árvores Staged/Unstaged, seleção múltipla com Ctrl/Shift e Stage/Unstage por arquivos/pastas.
- [x] Stage/Unstage de blocos e linhas individuais selecionadas.
- [x] Commit com mensagem/descrição, Amend e Commit and Push.
- [x] Descarte protegido de arquivos/blocos/linhas e edição de .gitignore pelos menus.
- [x] Criar, renomear, excluir e trocar branches locais.
- [x] Checkout de branches remotas com tracking e exclusão de branches remotas.
- [x] Definir/remover upstream e executar fast-forward.
- [x] Criar worktrees a partir de branches locais/remotas.
- [x] Criar tags anotadas, consultar detalhes, publicar e excluir tags locais.
- [x] Adicionar e editar remotes, renomear remoto e testar a conexão da URL.
- [x] Remover um remoto configurado pela interface.
- [x] Fetch, Pull e Push individuais, incluindo opções de tags e force push com lease.
- [x] Abrir formulário externo de Pull Request para provedores reconhecidos.
- [x] Listar, adicionar, atualizar, mover e remover submódulos pelo Git.
- [x] Abrir repositórios/submódulos no console, Explorer e editor compatível instalado.
- [x] Formulários únicos para as operações ajustadas e troca de branch/commit normal sem confirmação adicional.
- [x] Campo e contrato de identificação de conta preparados no diálogo de edição de remoto.
- [x] Gerenciamento de perfis com identidade Git e autenticação via Credential Manager/SSH da máquina.
- [x] Perfis de publicação por contexto: workspace tem prioridade sobre repositório; configuração global é o fallback sem perfil específico.
- [x] Ao receber falha de autenticação/permissão, oferecer outro perfil cadastrado ou acesso ao cadastro de novo perfil, sem repetição automática da operação.
- [x] Consolidar e validar o fluxo individual completo, com os testes e a cobertura exigidos (validação confirmada pelo usuário em 01/12/2026).

### Milestone 5 — Integração e recuperação (validada)

- [x] Salvar stash com nome e seleção de arquivos, listar, aplicar, renomear, exportar patch e excluir.
- [x] Salvar Snapshot individual sem retirar as alterações locais nem alterar o Stage original.
- [x] Merge com modos padrão, sem fast-forward, somente fast-forward e squash.
- [x] Rebase normal com autostash opcional.
- [x] Rebase interativo com reordenação/ações, inspeção dos commits, atualização de branches dependentes e backup opcional.
- [x] Checkout de commit, cherry-pick e revert.
- [x] Reset soft/mixed/hard, reword, edit, squash/fixup e drop de commits.
- [x] Resolução de conflitos e controles de continuar/abortar operações pendentes.
- [x] Pré-validação, tokens de estado e mensagens localizadas para falhas e resultados parciais.
- [x] Consolidar a validação integrada dos cenários de recuperação, conflitos e falhas parciais.

Milestone 5 concluída em **04/12/2026**, após validação manual dos cenários e aprovação da suíte executada pelo usuário: **1.118 testes de backend** e **1.322 testes de frontend**, sem falhas. Cobertura backend: **99,14% de linhas e 95,37% de branches**. Cobertura frontend: **99,85% de linhas, 98,41% de branches, 99,19% de funções e 99,54% de statements**, com os gates da execução aprovados.

### Milestone 6 — Operações coletivas

Fluxos de Fetch/Pull/Push/Checkout em lote implementados sobre as APIs individuais, com revisão e execução sequencial. Validação manual realizada em dois repositórios descartáveis com remotos locais, incluindo rejeições, revisão desatualizada, parada, navegação, perda de resposta, falha de atualização e perfis por contexto. A suíte anterior foi aprovada pelo usuário; os testes e a cobertura das correções finais do frontend aguardam nova execução manual.

- [x] Seleção de repositórios e estrutura visual dos atalhos de operações em lote.
- [x] Fetch All / Fetch dos repositórios selecionados.
- [x] Pull All / Pull dos repositórios selecionados.
- [x] Push All / Push dos repositórios selecionados.
- [x] Checkout All / Checkout dos repositórios selecionados.
- [x] Pré-validação e revisão das operações por repositório no lote.
- [x] Resultado por repositório, sucessos parciais e continuação controlada após falhas.
- [x] Ordem de execução por contexto, com arraste de Cards e setas na Lista, salva no navegador.
- [x] Validar manualmente os cenários coletivos possíveis com dois repositórios de teste.
- [ ] Confirmar os testes e a cobertura das correções finais do frontend.

Na listagem do Mission Control, catálogo ou workspace, escolha o escopo **selecionados** ou **todos** e a ação. **Todos** inclui todos os repositórios da página, inclusive os ocultos pelos filtros; o dialog permite ajustar a seleção antes da revisão. O botão **Fetch All** no workspace abre essa mesma revisão com todos os repositórios do workspace selecionados.

**Todos** é o escopo inicial. A numeração indica a ordem de execução: nos Cards, da esquerda para a direita e de cima para baixo, com o número no canto inferior direito; na Lista, de cima para baixo, com o número à esquerda. Arraste um Card pela sua área ou use os botões quadrados de subir/descer da Lista; Alt + seta para cima/baixo também permite mover pelo teclado. Ao mover, o seletor de ordenação passa para **Ordenação manual**. As opções A → Z e Z → A continuam disponíveis e também determinam a sequência de um novo lote. Os filtros de estado e ordenação usam Select do PrimeVue, preservando os valores e a seleção por contexto.

Na Lista, os botões usam o SVG de chevron Cosmic e cada um ocupa metade da faixa lateral, acompanhando a altura da linha. Nos Cards, uma prévia opaca acompanha o cursor e os demais abrem espaço durante o arraste, com animação desativada quando há preferência por movimento reduzido. A nova ordem só é salva ao soltar sobre a coleção; cancelar o arraste ou soltar fora mantém a ordem anterior.

O destino do arraste usa as posições da grade registradas no início do gesto, acompanhando o deslocamento da coleção durante a rolagem. Assim, um card animado passando sob o cursor não provoca trocas repetidas; os espaços entre cards também aceitam o drop.

A ordem personalizada é compartilhada entre Cards/Lista e salva no navegador por contexto da página (workspace, catálogo ou Mission Control). Filtros não renumeram a lista completa: itens ocultos mantêm suas posições, podendo haver intervalos na numeração visível. Mover com um filtro ativo reorganiza somente as posições dos itens visíveis. **Todos** inclui os ocultos nessa sequência; **Selecionados** segue a mesma ordem, independentemente da sequência em que os checkboxes foram marcados. Novos cadastros entram após os itens salvos, e cadastros removidos não aparecem. Uma revisão já preparada mantém a ordem daquele lote; para usar uma nova sequência, iniciar **Novo lote**. Durante processamento do lote, a reordenação fica bloqueada.

A revisão consulta cada repositório sem executar a mutação e mostra origem/destino e comandos. Fetch usa `origin`, ou o primeiro remoto configurado quando não há `origin`, mostrado antes de executar; não faz prune. Pull e Push exigem upstream remoto configurado para o branch atual. Pull permanece fast-forward only; Push não usa force nem publica tags. Checkout exige branch local existente, preserva alterações e não cria branch/tracking automaticamente. Repositórios sem remoto ou já no branch solicitado são ignorados explicitamente; erros de revisão não impedem executar os outros itens preparados.

Ao executar, o cliente processa um repositório por vez usando os tokens revisados nas APIs individuais. O backend continua revalidando o estado e o perfil efetivo sob o lock compartilhado do diretório Git; alterações externas invalidam o plano, sem nova tentativa automática. Cada request preserva seu contexto: workspace tem prioridade de perfil, enquanto ações do catálogo/Mission Control usam o contexto individual do repositório, sem escolher um workspace implicitamente.

Uma falha pausa o lote. **Continuar pendentes** executa somente os itens ainda preparados; sucessos e falhas anteriores não são reenviados. A falha pode ter efeitos parciais, que ficam disponíveis para inspeção nos resultados e no estado local. **Parar após o atual** aguarda a operação atual e sua atualização local, sem começar o próximo item e sem rollback. Fechar o dialog ou navegar dentro do aplicativo não reinicia nem encerra a sequência: o store mantém os resultados durante a sessão e a listagem permite reabri-los. **Novo lote** inicia outra seleção explicitamente; os resultados não constituem histórico persistente.

Na Milestone 7 a execução dos lotes revisados foi transferida para a fila do backend. Fechar o dialog ou recarregar o navegador preserva o acompanhamento no painel **Operações**. Respostas perdidas são reconciliadas por leitura do histórico, sem reenviar comandos. Resultados incertos exigem conferir o repositório antes de outra mutação. Reiniciar a API marca execuções incompletas como interrompidas, sem retomá-las automaticamente. Detalhes e checklist: [Execução e observabilidade](docs/operations-and-observability.md).

### Milestone 6.5 — Contas e autenticação por contexto (concluída e validada)

Aceite final confirmado pelo usuário em **08/12/2026**, incluindo testes funcionais, suítes unitárias e cobertura mínima de 95%. As marcações registram a confirmação do usuário, sem nova execução de testes pelo agente ou novos percentuais publicados. O [guia](docs/git-accounts-and-profiles.md) preserva o histórico da inspeção no Chrome:

- [X] Conexão e listagem de repositórios com duas contas GitHub e uma Azure já conectadas pelo usuário.
- [X] Cancelamento do dialog GitHub antes/depois de gerar código, sem cadastrar outra conta.
- [X] Falha de rede navegador–backend no login (Offline somente na aba), mensagem de erro sem cadastro/repetição e restauração da conexão. A validação complementar de queda backend–provedor foi incluída no aceite do usuário.
- [X] Perfil HTTPS temporário associado a uma conta, identidade efetiva no workspace Teste e Fetch no GitCosmosTest1 sem erro exibido; restauração do vínculo original e remoção do perfil temporário.
- [X] Configuração explícita da máquina no workspace de teste, com mudança visível da identidade efetiva.
- [X] Textos de contas em pt-BR/es/en, alternância Light/Dark e fotos circulares Gravatar dos perfis, com indicação da origem e link.

Os testes agregados de permissões exclusivas, concorrência, renovação/revogação, SSH e cobertura abaixo foram marcados como concluídos por confirmação do usuário. Conectar uma conta não associa automaticamente os perfis existentes: selecione-a em um perfil HTTPS para usar sua autenticação.

Objetivo: permitir usar várias contas na mesma máquina e escolher efetivamente a identidade e a autenticação de cada operação, sem trocar a configuração Git global nem aproveitar silenciosamente uma credencial de outra conta. Implementação por token pessoal/API token, SSH e login GitHub.com por Device Flow concluída; validação funcional e cobertura aprovadas pelo usuário. Consulte o [guia de contas e checklist manual](docs/git-accounts-and-profiles.md).

Na seção **Contas Git** das configurações, o botão **?** abre a ajuda de conexão. Os tópicos expansíveis explicam GitHub por navegador/PAT, GitHub Enterprise, Azure DevOps, GitLab, Gitea, Bitbucket Cloud/Server/Data Center e SSH, incluindo permissões, expiração, configuração de perfis por contexto e links oficiais. A ajuda está disponível em pt-BR/es/en e não inicia autenticação ou altera credenciais.

- [x] Base existente: cadastro de perfis de autoria/autenticação e atribuição por workspace ou repositório, com recuperação após falha de permissão.
- [x] Gerenciar contas separadamente dos perfis de autoria: provedor, servidor, usuário, estado da conexão e associação entre conta e perfil.
- [x] Validar/autenticar contas por token pessoal/API token, atualizar credenciais, desconectar e remover cadastros locais, começando por GitHub e Azure DevOps; distinguir desconexão local de revogação no provedor.
- [x] Login GitHub.com pelo navegador com Device Flow, código temporário, cancelamento e reconexão da conta selecionada; acesso e refresh token ficam no cofre do Windows, com renovação antes do uso quando necessário.
- [ ] Evolução futura, fora do aceite da 6.5: login OAuth para Azure DevOps e outros provedores: depende dos registros de aplicativo e fluxos específicos, sem bloquear o uso por token/SSH.
- [x] Incluir GitHub Enterprise, GitLab/GitLab Server, Bitbucket/Bitbucket Server e Gitea, respeitando autenticação e endereço de cada serviço.
- [x] Listar, pesquisar e paginar os repositórios acessíveis pela conta, com clonagem usando a conta selecionada.
- [x] Consultar estado da conta e oferecer notificações configuráveis, com eventos de falha/recuperação de conexão a cada 5/15/60 minutos, desativados por padrão e sem reload ou fetch. Não são notificações de issues/PRs.
- [x] Gerenciar chaves SSH: descobrir/listar pares, gerar Ed25519 sem senha mediante consentimento explícito, copiar chave pública/caminho para o perfil e diagnosticar o agente; conexão Git validada nas operações. Chaves com senha exigem agente já carregado.
- [x] Guardar tokens e segredos no mecanismo seguro do sistema operacional, nunca no SQLite, no armazenamento persistente do navegador, em URLs persistidas ou em logs; não importar contas de outros clientes automaticamente.
- [x] Aplicar a conta selecionada à autenticação real de HTTPS/SSH em todos os caminhos: clone, fetch, pull, push, tags, remotes, submódulos e operações coletivas, incluindo as operações compostas.
- [x] Preservar a prioridade **workspace → repositório → máquina**, inclusive quando o workspace escolher explicitamente a configuração da máquina; fora de workspace, usar o perfil do repositório sem escolher um workspace implicitamente.
- [x] Impedir fallback silencioso para outra conta quando uma conta específica estiver associada ao perfil; informar conta/perfil efetivo e oferecer correção quando faltar autorização. Perfis HTTPS antigos sem associação mantêm o Credential Manager da máquina, indicado explicitamente no formulário.
- [x] Permitir configurar nome/e-mail específicos ou herdados nos dialogs do workspace/repositório; exibir os valores globais em modo somente leitura quando usados, distinguindo autoria de autenticação.
- [x] Preservar o contexto ao selecionar outra conta/perfil ou cadastrar um novo após falha, sem repetir operações automaticamente nem repetir etapas já concluídas.
- [x] Validar duas contas no mesmo provedor e repositórios com permissões distintas; o mesmo repositório em dois workspaces deve usar as respectivas contas sem sobrescrever configuração permanente ou interferir em operações concorrentes.
- [x] Validar autenticação HTTPS/SSH, credencial expirada/revogada, ausência de permissão, cancelamento, resultados parciais, isolamento entre perfis e remoção de segredos dos diagnósticos.
- [x] Consolidar testes unitários, cobertura mínima de 95% e validação manual antes de avançar para a Milestone 7.

Exemplo de aceite: repositório com perfil A, Workspace 1 com perfil B e Workspace 2 com perfil C. Operações iniciadas no Workspace 1 usam B; no Workspace 2 usam C; fora de workspace usam A. A conta global só é usada quando a resolução do contexto assim determinar. Configurar nome/e-mail do commit não concede acesso ao remoto.

### Milestone 7 — Execução e observabilidade (concluída)

- [x] Cancelamento de requisições/processos e descarte de respostas antigas nos fluxos individuais implementados.
- [x] Bloqueio de mutações pelo diretório Git compartilhado, inclusive entre worktrees/workspaces.
- [x] Logs de requisições, correlação e classificação de falhas Git; diagnósticos são limitados e têm credenciais removidas antes de serem mostrados ao usuário.
- [x] Testes de falhas, estado alterado, cancelamento e preservação de arquivos nos fluxos implementados.
- [x] Monitoramento de alterações locais com FileSystemWatcher e notificações por consulta longa.
- [x] Registro básico de SignalR no backend.
- [x] Hubs/eventos SignalR para acompanhamento das operações, reconexão e consulta de recuperação sem repetição de comandos.
- [x] Painel de operações com fila no backend, progresso por repositório e resultados.
- [x] Histórico de execução em SQLite, consulta paginada e retenção de até 500 execuções concluídas por até 30 dias; somente metadados seguros.
- [x] Cancelamento de lotes, parada após comandos em andamento e paralelismo de 1 a 3 repositórios, limitado globalmente a 3 processos do executor coletivo.
- [x] Validação funcional no Chrome de execução sequencial/paralela nos dois repositórios de teste, parada/continuação, cancelamento, falhas, revisão desatualizada, reload, reconexão, reinício e benchmark. Testes backend de limites globais, retenção e expiração aprovados no log manual de 09/12/2026.
- [x] Benchmark local com tempos de leitura de status, referências e até 100 commits, relatório copiável e diagnóstico resumido/detalhado, sem caminhos, saída Git ou credenciais.
- [x] Executar a suíte backend: 1.314 testes aprovados, cobertura de 99,05% de linhas e 95,40% de branches, conforme log manual de 09/12/2026.
- [x] Executar a suíte frontend: 144 arquivos e 1.695 testes aprovados, conforme log manual de 09/12/2026.
- [x] Confirmar testes e cobertura mínima de 95% do frontend após complementar os cenários de reconexão, cancelamento, reconciliação de lotes e benchmark. Aprovação final informada pelo usuário em 09/12/2026, incluindo os testes complementares.

O executor aceita os lotes existentes de Fetch, Pull, Push e Checkout. A revisão continua obrigatória por repositório e os tokens são revalidados na execução. O padrão permanece sequencial e segue a ordem escolhida; com paralelismo, a conclusão pode ocorrer em outra ordem. Falha conhecida pausa os pendentes; resultado incerto cancela os pendentes. Não há rollback coletivo. Novas operações coletivas pertencem à Milestone 7.5.

Falhas nativas de Git nos lotes usam o dialog padrão de erro e podem ser reabertas pelo item do painel. O diagnóstico sanitizado é transitório (até 128 falhas por até 30 minutos na API), não entra no SQLite e deixa de estar disponível após reinício. O histórico conserva somente o estado/código/horários da falha.

### Milestone 7.5 — Workspace unificado e novas operações em lote (concluída e validada)

Uma única tela do workspace reúne as abas **Histórico**, **Alterações locais** e **Repositórios**, com acesso às operações coletivas de **Commit, Stash, Merge, Rebase e criação de tags**. Cada repositório mantém seu histórico, índice, arquivos e operações Git independentes. Os cenários funcionais foram validados, incluindo o complemento de escala/recuperação/perfis. O usuário confirmou em 10/12/2026 a aprovação de todas as suítes e da cobertura das correções finais, atendendo ao mínimo exigido de 95%. Consulte o [guia e checklist da Milestone 7.5](docs/workspace-unified-operations.md).

- [x] Histórico unificado: listar cronologicamente os commits carregados dos repositórios do workspace, identificando a origem de cada entrada, com filtros e paginação independente; não criar relações de ancestralidade entre repositórios independentes.
- [x] Abrir os detalhes do commit selecionado nessa tela, reutilizando as visualizações Commit, Changes e File Tree do respectivo repositório.
- [x] Alterações locais unificadas: agrupar arquivos por repositório, identificar conflitos e separar Staged/Unstaged, preservando seleção e rolagem quando nada mudar.
- [x] Exibir o diff do arquivo selecionado e permitir Stage/Unstage por arquivo, bloco ou linha, com seleção múltipla e revisão de descarte conforme os fluxos individuais existentes.
- [x] Commit em lote nessa mesma tela: escolher repositórios e usar mensagem compartilhada ou individual, respeitando o Stage de cada um e informando o SHA e o resultado de cada commit.
- [x] Stash em lote nessa mesma tela: guardar alterações com mensagem compartilhada ou individual e aplicar entradas explicitamente selecionadas por repositório, preservando as escolhas de manter/remover o stash após sucesso e os diagnósticos de conflitos/falhas.
- [x] Merge em lote nessa mesma tela: selecionar origem e estratégia por repositório, mostrar o branch atual como destino, revisar conflitos previstos e encaminhar conflitos reais ao resolvedor existente. Para outro destino, usar Checkout antes da revisão.
- [x] Rebase em lote nessa mesma tela: selecionar a base por repositório, pré-validar cada operação e permitir a recuperação individual com Continuar/Abortar quando necessária.
- [x] Criação de tags em lote nessa mesma tela: definir nome, mensagem e referência de destino por repositório, com preenchimento compartilhado opcional e publicação remota somente quando solicitada explicitamente.
- [x] Reutilizar seleção, ordem de execução, revisão por repositório e o executor da Milestone 7, mostrando progresso, diagnósticos e resultados na própria tela e no painel de operações.
- [x] Preservar o perfil efetivo do workspace, os locks e a revalidação do estado de cada repositório; tratar falhas parciais, cancelamento e respostas perdidas sem repetir mutações nem desfazer automaticamente operações já concluídas.
- [x] Validar cenários funcionais com históricos, branches e remotes diferentes, conflitos, perfis por contexto e alternativa explícita, workspaces com múltiplos repositórios, acessibilidade, pt-BR/es/en e Cosmic Dark/Light.
- [x] Reexecutar suítes e conferir cobertura mínima das correções finais, manualmente pelo usuário. Aprovação confirmada em 10/12/2026.

O Stash em lote opera entradas independentes de cada repositório. Os lotes novos usam execução sequencial e a ordem salva no workspace, preservando a seleção de cada submissão. O histórico agrupa os commits já carregados de cada repositório por data; **Carregar mais** consulta as páginas seguintes de cada origem. O snapshot de conjunto com registro de SHAs e restauração protegida continua previsto para a v0.3.

### Milestone 8 — Central de configurações, preferências e navegação

- [ ] Organizar configurações gerais em seções/cards; expandir os dialogs de workspace e repositório, indicando a origem e a herança de cada valor.
- [ ] Manter ações Git e controles de visualização em menus próprios; engrenagens abrem configurações com animação discreta, acessível e compatível com movimento reduzido, sem deslocar o conteúdo da página.
- [ ] Centralizar atalhos para abrir, inicializar e clonar; implementar busca rápida de repositórios, workspaces e comandos.
- [ ] Definir e implementar navegação por abas internas, abertura/fechamento e restauração de abas, sem confundir fechar aba com remover cadastro.
- [ ] Cadastrar pastas padrão para descoberta de repositórios e destino de clonagens.
- [ ] Configurar fonte dos diffs, exibição opcional de sinais de adição/remoção (desativados por padrão), destaque de sintaxe e largura de tabulação.
- [ ] Configurar ordem topológica/por data, indicadores de alterações, labels compactas e substituição de espaços em nomes de branches.
- [ ] Configurar comprimento do assunto, guia de coluna e correção ortográfica das mensagens; templates globais/por contexto e opção de Signed-off-by.
- [ ] Ler/editar explicitamente identidade Git global, diferenciando-a dos perfis por contexto, e oferecer configuração de avatares.
- [ ] Cadastrar ferramentas externas de diff/merge e shell padrão, com caminhos e argumentos validados, preservando as ferramentas já detectadas.
- [ ] Configurar links de issues globais e por contexto.
- [ ] Adicionar controles para alterações locais/todos os commits, localizar HEAD, ocultar detalhes/tags/stashes, recolher merges e filtrar a branch ativa, preservando seleção e rolagem.
- [ ] Configurar branch principal e preferência de merge sem fast-forward por contexto.
- [ ] Integrar preferências de fetch automático ao executor da Milestone 7, separadas do monitoramento local e sem executar mutações de publicação implicitamente.
- [ ] Validar persistência, herança, pt-BR/es/en, Cosmic Dark/Light, teclado e movimento reduzido, com testes e cobertura exigidos.

### Milestone 9 — Operações Git avançadas

- [ ] Inicializar Git Flow: detectar disponibilidade e configurar branches de produção/desenvolvimento e prefixos; planejar separadamente o ciclo completo de features/releases/hotfixes.
- [ ] Git LFS: detectar disponibilidade, configurar padrões em .gitattributes, consultar locks e executar fetch/pull/prune/desinicialização com progresso, avisos e confirmações adequadas.
- [ ] Aplicar patches com seleção, prévia, validação e tratamento de falhas; preservar a exportação já existente.
- [ ] Bisect guiado com revisão boa/ruim, acompanhamento, resultado e encerramento.
- [ ] Visualizar Reflog e commits não alcançáveis, distinguindo eventos do histórico comum.
- [ ] Consultar histórico por primeiro pai com paginação e grafo consistentes, além do recolhimento visual existente.
- [ ] Configurar atualização de submódulos após checkout e publicação após commit como opções explícitas, sem repetição automática e com resultado de cada etapa.

- [ ] Clonagem: escolher branch inicial e incluir submódulos, com seus novos dialogs implementados nessa etapa. Referência visual: **Cosmic Dialog System v3**, operação **Clonar repositório**; reutilizar a base em `src/frontend/src/shared/components/cosmic-dialog`.
- [ ] Revisar estratégias Merge/Rebase no Pull; até lá, preservar fast-forward only.
- [ ] Revisar Fetch com Prune e todos os remotes; não habilitar antecipadamente.
- [ ] Configurar inclusão de tags no fetch.
- [ ] Validar os fluxos avançados, dependências ausentes, cancelamento, conflitos e efeitos parciais com testes e cobertura exigidos.

### Milestone 10 — Estatísticas e exploração visual

- [ ] Estatísticas por período: commits por mês/contributor, totais e participação, com filtros e métricas definidos.
- [ ] Agregação opcional por workspace, distinguindo repositórios e evitando duplicidade de commits compartilhados.
- [ ] Treemap navegável com referência selecionada, métrica explícita dos blocos e integração ao histórico/autores do arquivo; não substituir a File Tree existente.
- [ ] Validar repositórios grandes, desempenho, estados vazios, cancelamento e acessibilidade das visualizações, com testes e cobertura exigidos.

### Milestone 11 — Distribuição v0.1.0

- [x] Documentação de desenvolvimento, arquitetura de pastas, execução e testes no README.
- [x] Build de produção do frontend e execução integrada com o backend.
- [ ] Empacotamento Windows e build self-contained com runtime .NET incluído.
- [ ] Fluxo de instalação/distribuição para o usuário final.
- [ ] Detectar, selecionar e validar a instalação do Git utilizada pelo aplicativo.
- [ ] Diagramas de arquitetura e documentação final da versão.
- [ ] Validação final do MVP, cobertura, instalação e atualização.
- [ ] Publicação da versão v0.1.0.

### Escopo adicional e exclusões

- [ ] Integração opcional com OpenAI para sugerir mensagens de commit: subetapa futura com autorização explícita de envio, prévia dos dados e armazenamento seguro das credenciais, sem bloquear a prioridade de contas Git da 6.5.

Custom Commands, Check for Updates/aba Updates, Exit e menu Window não fazem parte deste planejamento. Help Guide fica para evolução futura. As opções de contas previstas na 6.5 não devem ser adiadas para a central de configurações ou para integrações opcionais.

### Evoluções após o MVP

O Snapshot individual já implementado não representa o snapshot coletivo previsto abaixo.

- [ ] v0.2: exportar/importar workspaces em JSON portável e compartilhar configurações sem caminhos locais obrigatórios.
- [ ] v0.2: perfis de branches.
- [ ] v0.3: snapshots de conjuntos de repositórios, registro de SHAs e restauração protegida do conjunto.
- [ ] v1.0: polimento, estabilidade e documentação para a versão estável.
- [ ] Avaliar colaboração, sincronização e recursos cloud opcionais após o MVP.

## Requisitos

- Windows, Git no PATH, .NET SDK 10.0.300 (ou patch compatível com `global.json`).
- Node.js 24.21.0 e npm.

## Preparar

Na raiz do repositório:

```powershell
dotnet restore GitCosmos.slnx
cd src/frontend
npm ci
```

## Desenvolvimento com atualização automática

Durante o desenvolvimento, backend e frontend são executados em processos separados. O .NET executa a API; o Node.js executa o servidor de desenvolvimento do Vite, que atualiza a interface ao editar os arquivos Vue.

Terminal 1 — backend:

```powershell
Set-Location C:\Repos\GitCosmos
dotnet watch --project .\src\backend\GitCosmos.API
```

Terminal 2 — frontend:

```powershell
Set-Location C:\Repos\GitCosmos\src\frontend
npm run dev
```

- Interface de desenvolvimento: [http://127.0.0.1:5173](http://127.0.0.1:5173).
- Scalar: [http://127.0.0.1:5210/scalar/v1](http://127.0.0.1:5210/scalar/v1).
- OpenAPI: [http://127.0.0.1:5210/openapi/v1.json](http://127.0.0.1:5210/openapi/v1.json).
- Estado local: GET [http://127.0.0.1:5210/api/System/GetStatus](http://127.0.0.1:5210/api/System/GetStatus).

O Vite encaminha as chamadas `/api` recebidas na porta `5173` para o backend na porta `5210`, preservando o Host original para a validação de origem da API. Durante a edição do frontend, acesse a porta `5173` para acompanhar as alterações.

### Debug do frontend no Visual Studio Code

1. Abra **a pasta `C:\Repos\GitCosmos\src\frontend`** no VS Code (File → Open Folder). As configurações estão na pasta `.vscode` desse frontend; não é necessário abrir a solução .NET no VS Code.
2. Instale as dependências com `npm ci`, se ainda não tiver feito a preparação inicial.
3. Inicie o backend no Rider, mantendo a API em `http://127.0.0.1:5210`.
4. Em **Run and Debug**, selecione **GitCosmos: Frontend (Chrome)** ou **GitCosmos: Frontend (Edge)**.
5. Clique em **Run → Start Debugging** ou pressione **F5**.

O VS Code inicia a tarefa `GitCosmos: start Vite`, aguarda a mensagem de disponibilidade na porta `5173` e abre o navegador escolhido com o depurador conectado. O navegador correspondente precisa estar instalado. Os source maps permitem depurar o código fonte do frontend; coloque breakpoints no TypeScript ou no bloco `<script setup>` dos componentes Vue. As alterações continuam sendo atualizadas pelo Vite ao salvar.

Se você já iniciou `npm run dev` pelo terminal, selecione a configuração correspondente com **Vite already running**. Ela abre o navegador com debug sem tentar iniciar um segundo servidor na mesma porta. Esses perfis também servem para reutilizar o Vite entre sessões de debug.

O botão de parar encerra a sessão de debug do navegador. A tarefa Vite permanece no terminal dedicado do VS Code; para encerrar o servidor, use **Ctrl+C** nesse terminal ou **Terminal → Terminate Task** e selecione `GitCosmos: start Vite`. Nenhuma configuração inicia ou interrompe o backend do Rider, instala dependências ou executa testes automaticamente.

Os arquivos de configuração são `src/frontend/.vscode/launch.json` (perfis de navegador) e `src/frontend/.vscode/tasks.json` (inicialização e detecção de disponibilidade do Vite).

A interface permite selecionar português, espanhol ou inglês e consultar o estado do backend. Ela apresenta mensagens localizadas, carregamento e erros de conexão. Acesse **Workspaces** na navegação para criar e listar workspaces persistidos no SQLite. Os botões de cada workspace permitem renomear e confirmar a exclusão. O botão **Repositórios** permite adicionar um diretório Git existente, listar os vínculos e confirmar sua remoção. As operações Git de edição e sincronização serão implementadas nas próximas milestones.

## Workspaces — Milestone 2

- Criar workspace com nome obrigatório de até 100 caracteres, removendo espaços das extremidades, e seleção opcional de repositórios já cadastrados. Workspace e vínculos selecionados são gravados atomicamente; IDs inexistentes/inativos impedem a criação.
- Nomes ativos únicos sem diferenciar maiúsculas/minúsculas; conflitos retornam HTTP 409 localizado.
- Listar com paginação de base zero, 10 itens por página na interface e ordenação por nome.
- Renomear com as mesmas regras do cadastro, permitindo mudar a capitalização do próprio nome.
- Excluir após confirmação: o workspace fica inativo no banco e seus vínculos são removidos em uma transação. Repositórios e arquivos no computador são preservados.
- Estados de carregamento, lista vazia, erro com retry e mensagens em pt-BR, es e en.
- API: `POST /api/Workspace/CreateWorkspace` com `{ "name": "Meu workspace", "repositoryIds": [1, 2] }` (`repositoryIds` é opcional), `GET /api/Workspace/GetAllWorkspaces?page=0&pageSize=10`, `PUT /api/Workspace/UpdateWorkspace` com `{ "id": 1, "name": "Novo nome" }` e `DELETE /api/Workspace/DeleteWorkspace?id=1`, documentadas no Scalar.

Na confirmação de exclusão do workspace, **Remover todos os repositórios deste workspace do GitCosmos** vem desmarcado. Marcado, mostra os repositórios que serão removidos do cadastro global e os outros workspaces que perderão seus vínculos. Os arquivos locais, pastas `.git` e históricos não são apagados. O parâmetro opcional `removeRepositories=true` em `DELETE /api/Workspace/DeleteWorkspace?id=1&removeRepositories=true` executa a exclusão do workspace e dos cadastros/vínculos em uma única transação; falhas desfazem as mudanças no banco. Desmarcado, mantém os repositórios cadastrados e seus vínculos com os demais workspaces.
- IDs inválidos retornam HTTP 400, workspaces inexistentes/inativos retornam 404 e conflitos de nome retornam 409, com mensagens nos três idiomas.

O tooling EF 10.0.8 está fixado em `dotnet-tools.json`; para gerar migrations futuras, execute `dotnet tool restore` na raiz. Essa ferramenta não precisa ser executada para iniciar a aplicação.

Teste manual do fluxo: abra Workspaces, crie um nome e tente repeti-lo com outra capitalização. Renomeie, confira a persistência após reiniciar, cancele uma exclusão e depois confirme-a. Após renomear/excluir, a lista volta à primeira página para refletir a ordenação e evitar uma página vazia. Este incremento não altera o schema e não exige nova migration. O gerenciamento de repositórios descrito abaixo completa o escopo funcional da Milestone 2; esse incremento foi validado pelo usuário antes das melhorias de seleção de pasta e clonagem.

## Repositórios locais nos workspaces

No botão **Repositórios** de cada workspace, informe um caminho absoluto, sem aspas, para um diretório existente. O Git identifica a raiz da árvore de trabalho: informar uma subpasta produz o mesmo vínculo que informar a raiz. Caminhos com espaços e acentos, repositórios sem commits e worktrees vinculadas são aceitos. Repositórios bare são rejeitados porque não possuem árvore de trabalho.

- A identidade usa o caminho canônico retornado pelo Git, sem separador final e sem diferenciar maiúsculas/minúsculas no Windows. A validação usa [`git rev-parse --path-format=absolute --show-toplevel`](https://git-scm.com/docs/git-rev-parse.html).
- Um repositório pode pertencer a vários workspaces. Tentar repeti-lo no mesmo workspace retorna HTTP 409.
- Nome e caminho ficam visíveis na lista; a contagem do workspace é atualizada após adicionar/remover.
- **Remover vínculo** pede confirmação e afeta somente o workspace selecionado. Preserva os arquivos e os vínculos nos outros workspaces. A remoção continua disponível se o diretório tiver sido movido ou apagado fora do GitCosmos.
- Caminhos inválidos retornam 400; workspace/vínculo inexistente retorna 404. Git indisponível ou validação acima de 10 segundos gera mensagem localizada. O runner encerra o processo em timeout/cancelamento; requisições desconectadas não geram erro 500.
- Criação do registro e vínculo ocorre em uma transação SQLite, com verificação de workspace ativo e índices únicos. Não há nova migration neste incremento.

Endpoints documentados no Scalar:

- `GET /api/WorkspaceRepository/GetRepositories?workspaceId=1` — lista os vínculos, ordenados por nome/caminho.
- `POST /api/WorkspaceRepository/AddRepository` — JSON com `workspaceId` e `localPath` (o cliente HTTP serializa as barras do caminho).
- `DELETE /api/WorkspaceRepository/RemoveRepository?workspaceId=1&repositoryId=2` — remove o vínculo.

Teste manual sugerido: adicione a raiz de um repositório, tente repeti-la usando uma subpasta, vincule-o a outro workspace e remova o primeiro vínculo. Confira a persistência após reiniciar a API e a preservação dos arquivos e do segundo vínculo. As suites incluem testes isolados com Git real em diretórios temporários; o Git precisa estar no PATH do processo que executa os testes. As suites permanecem de execução manual.

## Selecionar pastas e clonar repositórios

### Adicionar repositórios de uma pasta principal

Em **Adicionar repositório local**, escolha ou digite a pasta e clique em **Adicionar repositório**. A detecção é automática, sem checkbox: se a pasta for a raiz de um repositório Git válido, somente ela será adicionada. Caso contrário, o sistema verifica apenas suas subpastas imediatas.

Por exemplo, se `C:\Repos\ReposTestes` não for uma raiz Git, o sistema verifica `GitCosmosTest1`, `GitCosmosTest2` e `OutraPasta`, que são seus filhos imediatos. Somente as pastas que forem raízes de árvores de trabalho Git válidas são vinculadas. Um repositório em `OutraPasta\RepositorioValido` não será encontrado nem adicionado. Se a pasta selecionada já for uma raiz Git, seus filhos não serão pesquisados. Não há busca recursiva, e links/junctions de diretórios são excluídos da enumeração.

O resultado apresenta o caminho e a situação de cada pasta: adicionada, já vinculada, ignorada ou com falha, além de um resumo com as quantidades. Duplicados não geram vínculos extras. Cada inclusão é independente: resultados anteriores permanecem vinculados se uma pasta posterior falhar ou a requisição for cancelada. O caminho principal é preservado para uma nova tentativa. Nenhum arquivo é alterado e não há nova migration.

Endpoint no Scalar: `POST /api/RepositoryImport/ImportRepositories`, com `{ "workspaceId": 1, "localPath": "C:/Repos/ReposTestes" }`. Retorna `CustomResponse` com `result.items` contendo `localPath`, `status` (`added`, `duplicate`, `ignored`, `failed`) e `message` localizada. O cliente não aplica timeout HTTP fixo a essa operação; cada inspeção Git mantém seu limite de 10 segundos. Falhas de execução do Git na pasta selecionada são retornadas como erro, sem iniciar uma busca alternativa.

### Seleção de pasta e clonagem

Ao abrir **Repositórios** de um workspace, escolha **Adicionar repositório local** ou **Clonar repositório**. O caminho pode ser digitado ou informado pelo botão **Selecionar pasta…**, que abre o seletor nativo do Windows e retorna o caminho completo. Cancelar a seleção preserva o valor anterior. A API precisa estar rodando em uma sessão interativa do Windows, no mesmo computador; digitar o caminho continua disponível quando o seletor não puder ser aberto. Nenhum arquivo é enviado pelo navegador.

Para clonar:

1. Informe a URL remota e uma pasta existente onde o novo diretório será criado.
2. Clique em **Revisar destino**. Por exemplo, `https://github.com/RafaelKampa/GitCosmosTest2.git` e `C:/Repos` apresentam `C:\Repos\GitCosmosTest2` como pasta a criar.
3. Confira o caminho e confirme a clonagem. O sistema executa Git e vincula o repositório ao workspace automaticamente.

O destino final não pode existir, mesmo vazio; arquivos existentes nunca são sobrescritos pelo fluxo de clone. A clonagem usa uma pasta temporária própria e só publica a pasta final ao concluir. O botão de cancelamento encerra a operação em andamento e tenta limpar essa pasta temporária. Um clone já concluído é preservado caso o vínculo ao workspace falhe; a mensagem orienta adicioná-lo como repositório local.

A seleção e a clonagem não têm o timeout HTTP de 30 segundos das consultas comuns. Há no máximo duas clonagens simultâneas no processo da API. Autenticação utiliza o Git Credential Manager ou SSH já configurado no computador; não informe tokens ou senhas na URL. HTTPS, HTTP, SSH, git e o formato SSH `git@host:owner/repository.git` são aceitos.

Endpoints adicionais, com mensagens em pt-BR, es e en e documentação no Scalar:

- `POST /api/LocalFolder/SelectFolder`: `{ "initialPath": "C:/Repos" }`; cancelar retorna `cancelled: true` sem alterar a entrada.
- `POST /api/RepositoryClone/Preview`: `{ "workspaceId": 1, "remoteUrl": "https://github.com/RafaelKampa/GitCosmosTest2.git", "parentPath": "C:/Repos" }`; calcula e valida o destino sem clonar.
- `POST /api/RepositoryClone/CloneRepository`: mesmos campos, mais `destinationPath` exatamente como recebido na revisão; clona e cria o vínculo.

Não há nova migration nem dependência de pacote para essas melhorias. Os novos testes usam repositórios temporários locais e não clonam a URL de exemplo. A validação manual deve conferir a seleção/cancelamento de pastas, a revisão do destino, a clonagem e a rejeição de uma pasta final já existente.
## Dashboard do workspace — Milestone 3

Na lista de workspaces, clique em **Abrir dashboard**, ou selecione o workspace no Explorer. A página `/workspaces/{id}` reutiliza a visão de repositórios do Mission Control, filtrada pelo workspace, com lista compacta ou cards, busca, favoritos, seleção e estado **Limpo**, **Com alterações**, **Com conflitos** ou **Indisponível**. O gerenciamento de vínculos continua disponível no botão **Repositórios**. As contagens detalhadas dos arquivos e os diffs ficam na tela individual.

O resumo mostra total de repositórios, modificados, atrás e à frente do upstream. Ahead/behind usam as referências locais existentes e não executam fetch; a falta de dados de rastreamento é indicada por `—`. O resumo conta repositórios, enquanto a linha/card mostra a quantidade individual de commits à frente/atrás. No detalhe, o total de arquivos alterados conta cada entrada Git uma vez; categorias podem se sobrepor. Arquivos ignorados não entram na contagem; submódulos aparecem como entradas do repositório principal.

A consulta usa [`git status --porcelain=v2 -z`](https://git-scm.com/docs/git-status), com nomes separados por NUL e detecção de renomeações, sem editar arquivos, atualizar o índice ou acessar remotes. As consultas são sequenciais por workspace, com no máximo duas leituras de estado simultâneas no processo da API. Cada comando mantém o timeout de 10 segundos; o cliente não aplica timeout fixo ao conjunto e cancela a requisição ao sair da página ou trocar workspace/idioma. Uma pasta removida, movida ou que deixou de ser raiz Git aparece indisponível sem ocultar os demais repositórios.

Alterações externas são detectadas pelo monitoramento local descrito abaixo. Para consultar manualmente sem acessar remotes, abra a seta ao lado de **Fetch** e escolha **Atualizar somente estado local**. As mensagens de erro são localizadas em pt-BR/es/en.

Endpoint no Scalar: `GET /api/WorkspaceDashboard/GetDashboard?workspaceId=1`, retornando `CustomResponse<WorkspaceDashboardResponse>` com identificação do workspace, instante de conclusão da leitura (`checkedAt`) e resultados por repositório. IDs inválidos retornam 400 e workspaces inexistentes/inativos retornam 404. Sem nova migration ou dependência.

Os testes preparados cobrem parsing, Git real em diretórios temporários (incluindo preservação do índice nas consultas), disponibilidade parcial, validações, cancelamento, contratos HTTP, componentes e navegação. Execute-os manualmente com o script indicado abaixo. Para validar visualmente, abra um workspace com repositórios limpos, alterados e um caminho indisponível; confira branch, contagens, atualização e os dois temas. A visualização individual de alterações locais está descrita abaixo; o histórico de commits e suas diferenças estão descritos na seção Histórico de commits.

## Abrir repositório e visualizar diferenças locais

No dashboard, clique em **Abrir repositório** no item desejado. A rota `/workspaces/{workspaceId}/repositories/{repositoryId}` abre uma tela com nome, caminho e branch do repositório. A lista lateral separa arquivos **Preparados para commit** e **Não preparados**. Um arquivo com alterações em ambos os lados aparece nos dois grupos. Conflitos ficam no grupo não preparado. Nomes e caminhos originais de renomeações são preservados.

Selecione um arquivo para ver o diff unificado, com números de linhas, contexto e adições/remoções destacadas pelos tokens dos temas Cosmic. A comparação preparada é entre HEAD e índice; a não preparada, entre índice e árvore de trabalho. Repositórios sem commits são aceitos. Arquivos novos não rastreados têm prévia textual UTF-8 apresentada como adições; arquivos vazios ou sem diferenças textuais têm mensagem própria.

Binários, conflitos e submódulos são identificados com explicações específicas. Conflitos possuem o resolvedor dedicado descrito abaixo; o conteúdo interno de submódulos continua fora desta tela. Saídas acima de 200.000 caracteres ou 4.000 linhas não são renderizadas; arquivos novos também têm limite de leitura de 200.000 bytes. Conteúdo não UTF-8 ou com NUL na prévia de arquivo novo é tratado como binário. Há limite de 1.000.000 de caracteres para a listagem de status. O processo continua drenando a saída ao atingir o limite, mantendo uso de memória limitado e respeitando timeout/cancelamento.

O backend verifica workspace ativo e vínculo em cada consulta, usa o caminho persistido e revalida a lista de alterações antes de gerar o diff. Seleções removidas ou que mudaram de grupo retornam 409 e pedem atualização. Caminhos são tratados literalmente, com rejeição de escapes do diretório, metadados `.git` e links/junctions em caminhos de arquivos. O [`git diff`](https://git-scm.com/docs/git-diff) é chamado sem shell, diff externo ou textconv. São apenas consultas: não há stage, unstage, commit ou escrita nos arquivos/índice por esta tela.

Use **Atualizar somente estado local**, na seta de **Fetch**, para solicitar uma nova leitura após edições externas. Trocar arquivo, repositório ou idioma, atualizar a lista ou sair cancela as consultas anteriores e descarta respostas tardias. Falhas de diff preservam a seleção e permitem **Tentar novamente**. Listagens e comparações têm mensagens em pt-BR/es/en. Não há dependências ou migrations novas.

Endpoints documentados no Scalar, ambos com envelope `CustomResponse`:

- `GET /api/RepositoryChanges/GetChanges?workspaceId=1&repositoryId=2`: identificação, branch/contagens e arquivos com os estados de índice e working tree.
- `GET /api/RepositoryChanges/GetDiff?workspaceId=1&repositoryId=2&path=src%2Fexample.txt&area=working`: comparação de um arquivo selecionado; `area` aceita `working` ou `staged`. O frontend codifica o caminho em parâmetros de consulta.

Validação manual sugerida: escolha um arquivo modificado, prepare parte das alterações e edite novamente. Compare os dois grupos, confira um arquivo novo, um binário e uma renomeação; troque rapidamente de arquivo e teste atualização e os dois temas. Os testes unitários preparados usam apenas fixtures temporárias locais, sem serviços externos; sua execução continua manual. O histórico/grafo, Stage/Unstage/Commit e seleção por linhas/blocos foram acrescentados nos incrementos seguintes. Comparação lado a lado continua pendente.

## Cosmic Explorer e Mission Control

A entrada `/` é o **Mission Control**: quatro indicadores de estado, atalhos para workspaces e repositórios do catálogo único. **Todos os repositórios** (`/repositories`) compartilha a mesma base visual; a visão de workspace aplica seu escopo. A logo PNG aprovada permanece no cabeçalho, sem fundo branco. Cores, foco, seleção e estados usam os tokens Cosmic existentes; H1 mantém a cor de marca aprovada.

O Explorer permanece à esquerda, com workspaces expansíveis e a seção **Sem workspace**. Nomes longos são abreviados visualmente; a largura pode ser ajustada em **Configurações**. O botão do cabeçalho recolhe a árvore. Em telas estreitas ela começa recolhida se não houver preferência salva. A barra inferior informa a disponibilidade do catálogo local e o total registrado. A antiga página de conexão continua em `/connection`, acessível por Configurações.

Os ícones Git reutilizam os SVGs em `src/frontend/src/shared/assets/icons/git` pelo componente compartilhado `GitIcon`: `git-branch-cosmic-violet.svg`, `git-remotes-cosmic-violet.svg`, `git-tags-cosmic-violet.svg`, `git-stashes-cosmic-violet.svg` e `git-submodules-cosmic-violet.svg`. Eles aparecem nos grupos do Explorer, nas referências do histórico e na lista de stashes. `BranchIcon` reutiliza o mesmo componente para as linhas de branches locais/remotas. O indicador de branch atual permanece distinto. Os assets são importados pelo Vite e podem ser incorporados como URLs `data:`; testes comparam a URL importada em vez de pressupor o nome do arquivo no `src`.

Nome/link navega; checkbox seleciona para um contexto independente. **Selecionar os visíveis** considera apenas as linhas resultantes da busca/filtros. Alternar lista/cards e trocar tema não apaga a seleção ou os filtros. Favoritos, tema, idioma, visualização, largura e recolhimento do Explorer ficam no navegador; filtros/seleção por escopo permanecem durante a sessão. Clicar no nome do repositório, pelo sidebar, catálogo ou workspace, sempre abre **Histórico**, mesmo que **Alterações locais** estivesse selecionada anteriormente. A aba escolhida manualmente continua ativa nas atualizações e mudanças de idioma, até uma nova navegação pelo nome do repositório. Na página do repositório, **Histórico** fica à esquerda e **Alterações locais** à direita.

**Adicionar repositório** no catálogo permite selecionar uma raiz Git ou um contêiner para detecção automática dos filhos imediatos, sem criar um workspace implícito. **Clonar repositório** também funciona sem workspace, preservando revisão/confirmação do destino e autenticação Git existente. Um cadastro por caminho canônico é reutilizado em todos os contextos. Remover um vínculo ou excluir workspace mantém o registro global e os arquivos; sem vínculos ativos, ele aparece em Sem workspace. A rota `/repositories/{id}` abre o repositório sem depender de workspace, com Histórico como aba inicial.

O detalhe do repositório tem cabeçalho compacto, indicadores de arquivos/ahead/behind e somente duas abas centrais: **Alterações locais** e **Histórico**. No Explorer, cada repositório possui uma seta independente para expandir sua navegação: atalhos para essas duas abas e grupos **Branches**, **Remotes**, **Tags**, **Stashes** e **Submódulos**. A estrutura também atende repositórios sem workspace, com recuo progressivo entre os níveis da árvore. Expandir o repositório não navega nem consulta o Git; abrir **Branches** consulta as branches locais, **Remotes** consulta as referências remotas já presentes no computador e **Stashes** lê os stashes locais. Nenhum fetch ocorre ao abrir esses grupos. O estado de expansão do repositório permanece durante a sessão, separado por workspace/repositório. Tags e submódulos configurados também são listados. Os títulos dos grupos oferecem menus com botão direito, conforme a seção de menus do Explorer.

### Branches locais

Expanda um repositório no Explorer e abra **Branches**. A lista identifica a branch atual, upstream conhecido localmente e uso em outra worktree. O campo compacto **Buscar**, acima de **Alterações locais**, é compartilhado pelos recursos daquele repositório: filtra branches locais/remotas e stashes por nome, referência, upstream ou SHA, sem diferenciar caixa. Ao buscar, os grupos são abertos para mostrar os resultados; não há campos duplicados dentro deles. Cada workspace também possui uma busca própria por nome ou caminho dos seus repositórios. Os campos usam a lupa SVG, placeholder traduzido em itálico e nome acessível, sem label visível. Clicar na branch apenas abre o histórico e move a seleção para seu commit da ponta; conserva **Todos os commits** ou qualquer filtro que você tenha aplicado explicitamente. Não faz checkout nem filtra automaticamente a ancestralidade dessa branch. Se necessário, carrega páginas adicionais e revela o commit recolhido dentro de um merge, mantendo os demais commits. Se o filtro excluir a ponta, os detalhes continuam acessíveis com aviso e o filtro é mantido.

Após confirmar um checkout local ou remoto, o GitCosmos consulta novamente as alterações locais. Se a árvore estiver limpa, abre automaticamente o **Histórico** e seleciona a ponta da branch. Se ainda houver alterações locais, mantém a aba em uso. A resposta de uma consulta antiga é ignorada ao trocar de repositório ou iniciar outra ação; falha na consulta não presume estado limpo.

Clique com o **botão direito** na linha de uma branch local ou remota, incluindo seus metadados de upstream, para abrir o menu daquele item. Os botões de três pontos foram removidos dessas linhas. Com a branch em foco, **Shift+F10** ou a tecla de menu de contexto também abre as opções; setas, Home, End e Escape permitem navegar/fechar. O menu fecha ao escolher uma ação, clicar fora ou mover o foco para outro item, e devolve o foco à branch após escolha/Escape. O clique simples continua selecionando o commit da branch no histórico e preserva seus filtros. Fetch e Pull executam diretamente ao selecionar a ação, sem revisão ou confirmação em diálogo; a pré-validação e os tokens de estado continuam internos. Falhas são exibidas sem repetição automática. Push e Merge usam uma única tela de configuração: Push permite escolher branch/destino, enviar tags e habilitar force push com lease explícito; Merge mostra origem/destino, modos padrão/sem fast-forward/somente fast-forward/squash e prévia de conflitos via merge-tree, sem tocar no working tree. A prévia não é uma garantia contra mudanças externas. Aplicar, renomear e excluir stash também executam no primeiro formulário, sem segunda confirmação. As demais operações mantêm suas revisões existentes. **Copiar nome** usa a área de transferência sem operação Git. Tags e submódulos listados também oferecem menus de contexto próprios, com ações limitadas ao item selecionado.

- **Criar:** informe o nome e selecione a branch de origem. Cria a partir do SHA exibido, sem trocar a branch atual, configurar upstream ou propagar a criação para submódulos.
- **Renomear:** altera o nome da referência e preserva sua configuração local. Permite renomear a branch atual; bloqueia branches em uso em outra worktree e destinos já existentes.
- **Trocar:** usa somente uma branch local existente e disponível. Exige árvore de trabalho limpa, incluindo ausência de arquivos não rastreados. Não descarta alterações, sobrescreve arquivos ignorados, atualiza submódulos ou cria branches por inferência de nomes remotos.
- **Excluir:** exige outra branch, fora de uso em qualquer worktree, com seus commits integrados ao HEAD atual. Usa `git branch -d`, sem exclusão forçada, e preserva os arquivos. O Git ainda pode recusar a exclusão por suas verificações de upstream.

O menu local também oferece **checkout em nova worktree**, **fast-forward para upstream**, **push**, **Pull Request**, **merge na branch atual**, **rebase normal/interativo da branch atual sobre a selecionada**, **nova tag** e **definir/remover tracking**. Fast-forward valida ancestralidade; para uma branch não ativa usa atualização da referência com SHA anterior esperado, sem sobrescrever commits divergentes. Push envia o SHA revisado a uma branch/remoto explícitos, sem force, mirror, tags ou submódulos implícitos. Worktree exige uma pasta absoluta nova, fora do repositório atual, com pai existente e sem junctions/links nos pais. Tags podem ser simples ou anotadas com mensagem, sem publicação automática.

### Branches remotas e integração

O grupo **Remotes** organiza branches por remoto configurado, ignora aliases simbólicos como `origin/HEAD` e permite buscar nomes. Seu menu tem checkout, worktree, pull para a branch atual, merge, rebase normal/interativo, Pull Request, nova branch/tag, exclusão remota e cópia do nome. Checkout cria uma branch local com tracking; se o nome escolhido já existir e acompanhar aquela mesma referência, abre sua ponta local sem fazer pull. Worktree remota cria uma branch local nova com tracking na nova pasta. Uma branch em uso em outra worktree não pode ser reutilizada como checkout local.

**Fetch** é uma ação explícita ao lado do nome do repositório e na barra de ações de sua página. **Pull** faz fetch da branch escolhida e tenta merge `--ff-only`, preservando alterações e arquivos ignorados; divergência gera falha sem merge automático. A exclusão remota exige digitar o nome completo e usa `--force-with-lease` exclusivamente como comparação do SHA revisado para remover a referência: se o servidor mudou, a exclusão é recusada. Isso não habilita push forçado de commits ou reescrita de branches remotas. URLs/destinos de push são revalidados e incluídos apenas no hash do estado; credenciais permanecem no Git Credential Manager/SSH.

Merge e rebase exigem árvore limpa e branch atual ativa. Rebase avisa sobre reescrita e referências remotas conhecidas; não usa autostash, atualizações implícitas de outras branches nem push automático. O modo interativo permite reordenar de 1 a 200 commits lineares e escolher **Pick**, **Drop**, **Squash** e **Fixup**; Squash combina mensagens existentes. Não aceita comandos `exec` ou texto livre na sequência. O editor de sequência é um arquivo temporário gerado pelo servidor com apenas ações/SHA validados e removido após a chamada. Merges dentro do intervalo exigem tratamento separado.

Conflitos ou cancelamentos podem deixar merge/rebase pendente. Os controles **Continuar** e **Abortar** exigem revisão, e abortar avisa sobre perda das resoluções daquela operação. Conflitos agora possuem um fluxo dedicado de resolução em Alterações locais: leitura das três versões, edição ou escolha de uma versão, revisão e preparação do arquivo. O Stage/Unstage geral continua bloqueando conflitos; use a ação específica do resolvedor. Não há reset, descarte, retry ou rollback automático. Outros estados pendentes, como cherry-pick/revert/bisect, continuam bloqueando novas mutações.

**Pull Request** prepara um link HTTPS para o formulário do GitHub, GitLab.com, Bitbucket.org ou Azure DevOps, inclusive a partir dos formatos SSH suportados. A ponta local deve estar publicada na referência remota conhecida. O usuário abre o link para revisar e concluir no provedor; o aplicativo não publica PRs silenciosamente, não armazena tokens e não chama APIs de criação automaticamente. Servidores/provedores não reconhecidos retornam mensagem localizada.

Nomes têm até 255 caracteres e são validados pelo Git. A revisão inclui token de HEAD, referências, índice, status, worktrees, configuração de destino e request. Para rebase interativo, a edição da sequência exige nova pré-validação com o mesmo token de estado-base. O bloqueio de mutações é compartilhado com Stage/Unstage/Commit e com acessos por outros workspaces/worktrees. Ferramentas Git externas não participam desse bloqueio: em falha/cancelamento, atualizar antes de repetir. Sucesso ou resultado incerto atualiza o painel; o rascunho de commit será reiniciado, como informado na revisão.

API com `CustomResponse`, mensagens pt-BR/es/en e documentação Scalar: `GET /api/RepositoryBranch/GetBranches?repositoryId=2&workspaceId=1`, `GET /api/RepositoryBranch/GetResources?repositoryId=2&workspaceId=1`, `POST /api/RepositoryBranch/Prepare` e `POST /api/RepositoryBranch/Execute`. Use `workspaceId=0` para repositórios do catálogo sem contexto de workspace. O cliente envia IDs; o servidor resolve e valida a raiz cadastrada. Não há migration ou dependência nova. Testes deste incremento estão preparados e aguardam execução manual.

Stage, Unstage, Commit, Amend e Commit and Push preservam os fluxos individuais. O painel **Operações** acompanha os lotes executados pelo backend, com progresso real, controles e histórico persistido. A tela do workspace também reúne histórico, alterações locais e lotes de Commit, Stash, Merge, Rebase e tags; veja o [guia da Milestone 7.5](docs/workspace-unified-operations.md).

Novos endpoints do catálogo, todos documentados no Scalar com `CustomResponse`:

- `GET /api/RepositoryCatalog/GetExplorer`: metadados reais de workspaces ativos, repositórios únicos e IDs dos vínculos.
- `GET /api/RepositoryCatalog/GetOverview`: os mesmos dados com leitura real de estado Git por repositório.
- `POST /api/RepositoryCatalog/AddRepository`: `{ "localPath": "C:/Repos" }`, com relatório por pasta.
- `POST /api/RepositoryCatalog/Preview` e `/CloneRepository`: `remoteUrl`, `parentPath` e, na confirmação, `destinationPath`.
- `GET /api/RepositoryCatalog/GetChanges?repositoryId=1` e `/GetDiff?repositoryId=1&path=src%2Ffile.txt&area=working`: acesso ao registro global, com as mesmas proteções do diff.

As rotas e APIs existentes de workspace continuam disponíveis. Não há nova migration ou dependência. A validação visual considerou desktop, ambos os temas e largura de 390 px, usando dados locais reais. Execute manualmente a suíte completa para verificar testes e cobertura deste incremento.

### Alterações locais, Stage e commit

A seção **Alterações locais** apresenta duas árvores à esquerda: **Unstaged** acima e **Staged** abaixo, com pastas recolhíveis, ícones e indicadores `M` amarelo, `+` verde para adicionados (inclusive arquivos novos ainda não rastreados) e `−` vermelho para removidos. O diff fica à direita. O formulário com mensagem, descrição, checkbox **Amend** e botão com a quantidade de arquivos preparados ocupa toda a largura abaixo das duas colunas. Por padrão, os painéis de árvores e diff têm a altura de uma janela inteira (100dvh), ajustada automaticamente ao redimensionar. A página mantém sua rolagem para acessar títulos, caminho, indicadores, botões de navegação e o formulário de commit abaixo dos painéis. As árvores e o diff também têm rolagem interna; em janelas estreitas, os painéis são empilhados, cada um com a altura da janela. Stage/Unstage atua nos arquivos elegíveis do grupo ou na seleção de arquivos e pastas descrita abaixo. Operações mutáveis ficam bloqueadas enquanto há outra operação em andamento nesta tela.

Stage adiciona apenas os caminhos revisados ao índice; Unstage retira do índice e preserva os arquivos locais, inclusive antes do primeiro commit. Os caminhos são literais, limitados e validados na raiz persistida; metadados `.git`, escapes, links/junctions, submódulos, conflitos e operações Git em andamento são rejeitados neste fluxo inicial. Stage captura a versão atual do arquivo quando acionado. O rascunho de mensagem/descrição é preservado após Stage/Unstage e após falhas ou cancelamento da revisão.

Na árvore de arquivos, clique simples substitui a seleção, **Shift + clique** seleciona todos os itens visíveis entre a âncora e o item clicado, e **Ctrl + clique** alterna somente o item clicado (Cmd também é aceito). Clique no nome de uma pasta para selecionar seus arquivos, inclusive descendentes recolhidos; somente a **setinha** expande/recolhe. É possível retirar um arquivo da seleção de uma pasta com Ctrl. Stage/Unstage atua no conjunto selecionado; se a seleção for explicitamente esvaziada, o botão fica desabilitado. Antes de selecionar, o botão do grupo pode atuar em todos os arquivos elegíveis. O menu oferece ações explícitas para Stage All/Unstage All.

O diff carrega a seleção canônica automaticamente, sem checkboxes nem botão de ativação. Ao passar o mouse no código, **Unstaged** oferece **Stage** e **Descartar** para o bloco inteiro. Selecione texto com o mouse para aplicar às linhas alteradas abrangidas pela seleção. Em **Staged**, aparece somente **Unstage**, por bloco ou seleção. Stage/Unstage prepara e revalida a operação internamente e a aplica ao clicar; descarte exige uma revisão com o resultado e confirmação explícita. Adições e remoções são independentes: em substituições, selecione ambas para atuar na troca completa. O rascunho do commit é preservado.

Stage/Unstage por linhas atualiza somente a entrada do arquivo no índice e preserva os bytes do arquivo no disco. O backend reconstrói o resultado a partir do diff canônico e de IDs de linhas, sem aceitar patches ou comandos arbitrários do navegador. Tokens verificam HEAD, índice, diff e conteúdo local ao preparar e confirmar, com nova conferência imediatamente antes da gravação. Mudanças externas exigem atualizar e revisar novamente. Ferramentas externas não compartilham o bloqueio do GitCosmos; falha/cancelamento exige atualização explícita, sem retry ou rollback automático.

Descartar linhas/blocos desfaz somente as alterações não preparadas escolhidas no arquivo working, preservando o índice. Descartar toda uma adição não rastreada pode remover o arquivo, com aviso na revisão. CRLF uniforme é preservado; combinações de fim de arquivo inconsistentes, mixed EOL ou resultados de filtros que não correspondam ao texto canônico são recusados nesse fluxo parcial. O menu de arquivo também oferece descarte inteiro em Unstaged: restaura o conteúdo do índice e remove somente arquivos novos selecionados. Não há descarte na área Staged.

Clique com o botão direito em um arquivo de Unstaged/Staged para abrir o menu, preservando uma seleção múltipla que já o contenha. Fora dela, o clique seleciona somente o alvo. Opções: **Open**, External Diff, mostrar no Explorer, blame, histórico, Stage/Unstage, ação de todos os arquivos do grupo, stash dos selecionados, salvar como patch e copiar caminhos relativos/completos. Unstaged também oferece descarte e Ignore (arquivo, extensão ou pasta), permitido somente para não rastreados. Ignore acrescenta regras literais ao .gitignore da raiz, sem preparar arquivos. Descarte e ignore exigem revisão e token do estado. Esses menus limitam lotes a 500 caminhos, 2 MB por arquivo e 20 MB no conjunto lido; consultas e patches completos têm limites de saída.

**Salvar stash** abre um diálogo com os arquivos alterados elegíveis e caixas de seleção, inicialmente marcadas conforme a seleção no menu. É possível incluir arquivos dos dois grupos, ajustar a seleção e informar uma mensagem opcional de até 200 caracteres, sem quebras de linha. **Salvar stash** confirma essa seleção e revalida o estado antes da escrita. A mensagem faz parte do token de revisão; em branco, o Git usa sua mensagem padrão. O comando nativo `git stash push --include-untracked` é limitado aos caminhos escolhidos e guarda tanto o lado staged como o unstaged. Exige commit inicial, ausência de conflitos/operações pendentes e mantém as restrições de arquivos compatíveis dos menus. Uma execução com resultado incerto exige atualização explícita, sem repetição automática. Não há apply, pop ou drop automático.

O grupo **Stashes** lê até 500 entradas do Git local, incluindo as criadas por outras ferramentas, e oferece atualização manual. Após salvar pelo GitCosmos, a lista aberta e o histórico são atualizados sem apagar o rascunho do formulário de commit. Cada entrada mostra mensagem/referência e apresenta SHA e data no tooltip. Clicar em um stash abre o **Histórico**, seleciona seu SHA e posiciona a lista nessa linha, preservando os filtros atuais. Os detalhes usam as mesmas abas **Commit**, **Changes** e **File Tree**, com arquivos, diffs e conteúdo no painel existente, sem diálogo separado. Se um filtro explícito excluir o stash, seus detalhes ficam acessíveis com aviso, assim como ao selecionar uma branch.

Em **Todos os commits**, o grafo inclui os stashes anteriores do reflog, cada um identificado por uma pill `stash@{n}` e ligado ao commit de origem. Os commits auxiliares que guardam índice e arquivos novos são omitidos do grafo. A paginação conta as linhas visíveis, e o snapshot também detecta alterações no reflog dos stashes. O filtro explícito de branch mantém sua ancestralidade. As leituras são limitadas a 500 stashes e 10.000 commits examinados por consulta que precise filtrar os auxiliares; ao exceder um limite, a API informa a falha em vez de devolver resultado incompleto.

Arquivos novos são mantidos no terceiro parent do formato nativo do stash; um stash só com arquivos novos pode ter o diff principal vazio sem estar vazio. Os detalhes e a árvore consultam esses snapshots adicionais. Arquivos existentes apenas no índice salvo também são incluídos, com diff contra a base correta. A leitura não aplica nem remove stashes e não altera arquivos locais. Aplicar e excluir estão disponíveis nos menus de stash; a remoção após aplicar é opcional e só ocorre em sucesso.

**Open** abre a janela **Abrir com** do Windows, para o usuário escolher o programa. External Diff usa as ferramentas suportadas detectadas (VS Code/Visual Studio), sobre snapshots temporários. No texto selecionado, o botão direito oferece **Abrir na linha em…**, histórico das linhas, copiar o texto e copiar como patch. A lista de navegação por linha é descoberta em instalações reconhecidas de VS Code, Rider (incluindo Toolbox), Visual Studio, Notepad++ e Sublime Text, filtrada por extensões de código/texto e capacidades do adaptador. Um programa ausente não aparece; nenhum caminho de executável vem do navegador. O diálogo Abrir com permite escolher outros aplicativos instalados.

Histórico das linhas usa blame do conteúdo da área correspondente para identificar a origem das linhas commitadas, seguido de log -L para seus intervalos de origem. Linhas novas sem commit podem não ter histórico; a interface informa a ausência. A consulta limita a 16 grupos de origem, 100 commits exibidos e 4 mil linhas de blame, com avisos de limite. Copiar como patch reconstrói um patch Git da seleção no backend, sem alterar arquivos ou índice; se a combinação isolada não puder ser representada, selecione também as linhas relacionadas. Ações nativas só são iniciadas por clique explícito do usuário; não executam o arquivo como programa.

Arquivos novos e removidos também permitem seleção parcial, inclusive antes do primeiro commit. CRLF, BOM UTF-8 e ausência de quebra final são preservados no formato do índice; arquivos novos usam a conversão de fim de linha e filtros clean do Git. Essa consulta pode criar objetos Git ainda sem referência, sem preparar arquivos nem alterar HEAD. O resultado selecionado é armazenado já no formato do índice, sem executar o filtro clean outra vez. Combinações que produziriam uma linha sem quebra antes de outras linhas são recusadas: selecione também as linhas relacionadas à alteração do fim do arquivo.

Binários, conteúdo não UTF-8, renomes, links, submódulos, mudanças apenas de metadados, conflitos/operações pendentes e conteúdo acima de 200 mil bytes/caracteres ou 4 mil linhas usam o fluxo de arquivo inteiro ou resolução específica. O botão original Stage/Unstage continua disponível. Nada desta seleção modifica arquivos não escolhidos, faz commit/push ou continua merge/rebase.

Commit abre uma revisão com mensagem, descrição e arquivos preparados. Confirmar cria o commit somente com o índice; alterações não preparadas não entram. Amend substitui o último commit e muda seu SHA, com aviso adicional quando há referência remota local conhecida que o contém. Amend sem arquivos novos no índice permite alterar apenas a mensagem. É necessário estar em uma branch ativa, com identidade Git configurada; hooks e assinatura configurados no computador são respeitados. Mensagem tem até 200 caracteres e descrição até 10 mil.

A seta do botão abre **Commit and Push**. Essa opção exige upstream configurado e um único destino de push, exibido na revisão; não cria configuração de upstream automaticamente. Após criar o commit, envia aquele SHA para a branch de destino explicitamente identificada, sem force, mirror, envio automático de tags ou push de submódulos. Não há fetch implícito. Credenciais continuam no Git Credential Manager/SSH já configurados. Se o envio falhar, for cancelado ou o destino mudar durante o commit, o commit local permanece: a resposta informa o SHA e o aviso de envio não confirmado. Atualize o estado e envie esse commit existente pela ferramenta Git; repetir um commit não é uma tentativa de push.

Endpoints POST `/api/RepositoryEdit/Prepare` e `/api/RepositoryEdit/Execute` seguem `CustomResponse`/Scalar e os três idiomas. Prepare valida o repositório e devolve um token do estado (HEAD, branch, status, índice, opções e destino); Execute revalida antes de escrever. Operações são serializadas por diretório Git comum, inclusive entre workspaces/worktrees, com um conjunto limitado de locks. A proteção é otimista em relação a ferramentas Git externas: evite modificar simultaneamente o índice por outro programa durante a execução. Falha ou cancelamento não desfaz comandos já concluídos; atualize e revise antes de repetir. Não há reset destrutivo, limpeza da árvore de trabalho ou rollback automático. Comandos mutáveis têm timeout de dois minutos e captura limitada; a interface não aplica o timeout HTTP curto às execuções.

Este incremento foi antecipado do fluxo individual da Milestone 4 por solicitação do usuário. Os testes novos foram preparados, incluindo push para um bare local temporário e falha de envio sem serviços externos; builds podem ser verificados pelo agente, mas testes/cobertura aguardam execução manual. Não há nova migration ou dependência. Histórico por arquivo e blame foram acrescentados ao explorador do commit; staging por trechos continua planejado.

### Resolução de conflitos

Em **Alterações locais**, selecione um arquivo em conflito para abrir o resolvedor no lugar do diff comum. Os cards identificam as versões **Local/ours (índice 2)** e **Recebida/theirs (índice 3)**, inclusive quando ausentes, binárias ou grandes demais para a prévia. Durante rebase, ours representa a base de destino e theirs o commit reaplicado; a interface exibe esse aviso.

Selecione um único card para usar aquela versão inteira e confirme a resolução. **Merge** abre o editor com as duas versões acima e o resultado completo, editável, abaixo. Selecione cada conflito à esquerda, à direita ou em ambos os lados; ao combinar os dois, a ordem de seleção determina a ordem do código. Os checkboxes superiores selecionam todos os conflitos daquele lado. As setas navegam entre conflitos e posicionam os três painéis; o contador informa resolvidos/total, com estado vermelho ou verde e texto. O resultado não exibe marcadores Git e só pode ser confirmado quando todos os conflitos tiverem uma escolha ou edição manual. Edições nos trechos comuns não resolvem conflitos pendentes. CRLF é preservado ao salvar arquivos nesse padrão.

Nas opções de resolução também é possível remover o arquivo ou preparar o conteúdo já resolvido externamente; a revisão desses caminhos usa o mesmo rodapé Cosmic dos demais dialogs. O índice e a árvore de trabalho dos demais arquivos não são alterados. Marcadores Git remanescentes bloqueiam a gravação. Uma versão ausente implica remoção do arquivo. Binários podem ser resolvidos escolhendo um lado inteiro ou preparando uma resolução externa, sem conversão dos bytes.

**Editar em ferramenta externa** oferece VS Code e Visual Studio quando detectados na máquina. O merge externo recebe cópias separadas da base e dos dois lados e grava somente o arquivo de trabalho; não prepara nem continua a operação automaticamente. Sem ferramenta detectada, mantém-se a abertura no editor de texto disponível. Após salvar, use **Atualizar estado** no resolvedor antes de revisar/preparar. Atualizar substitui o rascunho local do resolvedor. Links/junctions, submódulos e conflitos que envolvam diretórios exigem tratamento externo; o resolvedor não os segue. A leitura de cada blob/arquivo tem limite de 2 MB e a prévia/edição textual, 200 mil bytes/caracteres (o resultado editado deve caber em 200 mil bytes UTF-8).

Ao confirmar, a API revalida arquivo, índice, HEAD e metadados de merge/rebase com token sob o mesmo bloqueio de mutações das branches e commits. Se algo mudar, uma nova leitura/revisão é exigida. A escrita usa temporário no mesmo diretório antes da substituição, seguida de git add --all apenas no caminho literal. Se preparar falhar ou for cancelado após a escrita, o arquivo pode já conter a resolução: atualize antes de repetir. Não existe rollback ou retry automático. Ferramentas externas não participam do bloqueio do aplicativo.

A página também apresenta **Continuar** e **Abortar** para merge/rebase pendente, reutilizando as revisões das operações de branch. Continuar fica desabilitado enquanto houver conflitos conhecidos. Resolver um arquivo não faz commit nem continua a operação automaticamente; o rascunho de commit permanece ao atualizar a lista após uma resolução. Cherry-pick/revert/bisect seguem fora deste fluxo e precisam ser concluídos externamente.

API no Scalar: GET /api/RepositoryConflict/GetConflict e POST /api/RepositoryConflict/Prepare, Resolve e External. Contratos com IDs de catálogo/workspace e caminho literal, CustomResponse, FluentValidation e erros pt-BR/es/en. Não há migration nem dependência nova. Os testes novos foram preparados, sem execução automática pelo agente.

### Histórico de commits

Na tela individual de um repositório, abra **Histórico**. A aba apresenta grafo e lista paginada de commits das referências locais, com linhas compactas e colunas para mensagem, autor com avatar, SHA e data/horário no idioma escolhido. Branches, tags e referências remotas aparecem em pills com ícones e nome curto; o nome completo fica disponível ao passar o mouse, e a branch atual recebe uma marca. O card do grafo fica acima dos detalhes, ambos com largura total. A altura máxima do grafo é 36vh no desktop e 22,5vh nas telas menores, metade da anterior, com rolagem interna. As linhas do grafo continuam entre páginas; pais ainda não carregados permanecem como linhas de continuação. Nenhum fetch é iniciado ao navegar. O histórico disponível em clones rasos segue os objetos presentes no computador.

Use **Branch** e **Buscar commit**, depois **Filtrar**, para consultar uma branch local específica e/ou mensagem (assunto e descrição) ou início do SHA, sem diferenciar caixa. A pesquisa é literal: `[` e `*` não são expressões regulares. As opções de branch são consultadas ao focar o seletor. **Todos os commits** restaura o escopo geral. O backend pesquisa além das páginas carregadas e pagina os resultados; o token vincula a continuação às referências e aos filtros. Mudar filtros reinicia a página e cancela detalhes/diffs anteriores. Filtros explícitos permanecem durante a sessão; clicar numa branch local/remota apenas muda a seleção, preservando inclusive a busca. Se a ponta não estiver carregada, a navegação tenta carregar até 200 páginas adicionais; detalhes continuam disponíveis se o filtro a excluir ou ela estiver fora desse intervalo. Nenhum desses controles faz checkout. A pesquisa textual examina no máximo 10 mil commits por consulta; exceder o limite retorna erro para refinar o escopo sem apresentar resultados parciais como completos. O grafo filtrado conserva somente commits e conexões conhecidas, sem inventar ligações. Os parâmetros opcionais `branch` e `search` de `GetHistory` preservam compatibilidade com as requisições anteriores.

As referências aparecem em uma linha abaixo da mensagem, somente quando presentes. Mensagens ou conjuntos de pills maiores que a coluna oferecem setas para rolar lateralmente, com movimento suave e respeito à preferência por movimento reduzido. As setas não selecionam o commit. Cada linha do grafo usa uma cor dos tokens globais da paleta Cosmic, com cores preservadas ao recolher/expandir; os nós são círculos sem escala desigual. Merges possuem círculos maiores com seta para baixo (expandido) ou direita (recolhido).

Clique no círculo de um merge para ocultar ou mostrar os commits alcançáveis pelos pais secundários que não pertencem à ancestralidade do primeiro pai. A ação altera somente a visualização das páginas já carregadas; carregar mais mantém os recolhimentos e aplica-os aos novos commits. Merges aninhados preservam seu estado até atualizar o histórico ou trocar de contexto. Se o commit selecionado for ocultado, os detalhes passam para o merge. Nenhuma operação de merge Git é executada por esses controles.

As fotos do histórico e dos detalhes do commit são redondas. Elas usam [Gravatar](https://docs.gravatar.com/sdk/images/) pelo SHA-256 do e-mail normalizado do autor, com carregamento lazy via HTTPS e sem enviar referrer. Quando não há imagem disponível, e-mail ou conexão, aparecem iniciais locais. A consulta de avatares depende desse serviço externo; a navegação e os dados Git continuam locais.

Selecione um commit para consultar sua mensagem completa, autor/e-mail, pais e arquivos alterados. Clique no nome de um arquivo para visualizar seu diff unificado em um acordeão imediatamente abaixo dele; clicar novamente fecha. Somente um arquivo pode ficar expandido por vez. Fechar ou trocar de arquivo cancela consultas pendentes e descarta respostas atrasadas; o botão de retry mantém o acordeão aberto. A comparação usa o primeiro pai do commit, inclusive em merges; commits iniciais são comparados com a árvore vazia. Renomeações preservam o caminho original; binários e diferenças acima do limite recebem aviso. Conteúdo de commits é tratado como texto, sem executar HTML, filtros externos ou leitura de arquivos da árvore de trabalho.

O painel do commit possui três abas. **Commit** organiza autor com foto redonda maior, data/hora, referências, SHA, pais, mensagem e arquivos alterados, preservando os diffs em acordeão. **Changes** exibe somente a árvore de arquivos alterados à esquerda e o diff do arquivo selecionado à direita. **File Tree** mostra a árvore completa daquele commit, incluindo arquivos que não foram alterados nele, e o conteúdo do arquivo selecionado. As leituras vêm dos objetos Git da versão selecionada; não usam o conteúdo atual do disco. A divisão entre árvore e conteúdo pode ser redimensionada e fica salva no navegador.

Cada arquivo possui um menu de três pontos. Em Commit/Changes: abrir, diff externo, mostrar no Explorador de Arquivos, restaurar o estado neste commit ou antes dele, blame/linha do tempo, histórico, mostrar em File Tree, salvar como e copiar caminho relativo/completo. Em File Tree, o menu omite diff, restauração e o atalho para a própria árvore. Arquivos removidos podem ser abertos/salvos pela versão do primeiro pai, quando existente; o diff continua comparando a remoção. Submódulos não são tratados como blobs de arquivo.

**Abrir** exporta a versão selecionada para uma pasta temporária e abre como documento no VS Code, com extensões desabilitadas, ou no Bloco de Notas. Nunca executa o arquivo do commit. **Diff externo** oferece VS Code e Visual Studio quando detectados nos diretórios de instalação compatíveis do Windows e compara cópias temporárias das versões do primeiro pai e do commit; adições/remoções usam um lado vazio. Esses arquivos temporários podem permanecer no diretório temporário do sistema enquanto o editor os usa. **Mostrar no Explorador de Arquivos** revela a localização atual, ou o diretório existente mais próximo. **Salvar como** entrega os bytes originais ao navegador; a seleção do destino segue as configurações de download do navegador.

Restaurar exige uma revisão com caminho/versão e aviso explícito de perda das alterações locais daquele arquivo. A confirmação revalida o conteúdo local, HEAD, status e índice sob o bloqueio compartilhado por worktree/common Git directory. A operação altera somente o arquivo da árvore de trabalho; não modifica o índice nem cria commit. Se a versão escolhida não possui o arquivo, a revisão informa sua remoção. Para renomeações, a opção antes do commit usa o conteúdo do caminho original no caminho selecionado. Estados Git em andamento, links/junctions e caminhos fora da raiz são recusados. Não há retry ou rollback automático.

Histórico de arquivo segue renomeações e exibe até 100 commits anteriores a partir do commit selecionado, com aviso de limite. Blame mostra linha, autor, data e commit; clicar no SHA move a seleção no grafo, preservando seus filtros. A árvore admite até 10 mil entradas e os blobs até 2 MB. Prévia textual UTF-8 e blame exibem até 4 mil linhas com aviso; arquivos binários podem ser baixados sem conversão. As leituras de metadados/blame são limitadas a 2 milhões de caracteres, sem apresentar uma saída Git truncada como completa. Arquivos locais acima de 8 MB não são restaurados por esse fluxo.

API adicional no Scalar: GET /api/CommitExplorer/Tree, File, History, Blame e Tools; POST /api/CommitExplorer/PrepareRestore, Restore e Desktop. Os requests carregam repositoryId/workspaceId, SHA completo e caminho literal; a raiz é resolvida pelo catálogo e vínculo. Controllers finos mantêm CustomResponse, validação, exceptions/middlewares globais e pt-BR/es/en. Não há migration ou dependência nova. Testes preparados aguardam execução manual.

O visualizador mostra somente as linhas de código do diff, com suas cores e numeração: cabeçalhos Git (`diff --git`, `index`, `---`, `+++`) e cabeçalhos de blocos (`@@`) ficam ocultos. Linhas de código que começam com esses caracteres são preservadas. Mudanças somente de metadados exibem a indicação de ausência de diferenças textuais. Os indicadores de arquivo são compartilhados entre histórico e alterações locais: `M` amarelo para modificado, `+` verde para adicionado e `−` vermelho para removido, com descrição traduzida ao passar o mouse.

Endpoints de consulta, com `CustomResponse`, validação e documentação no Scalar:

- `GET /api/RepositoryHistory/GetHistory?repositoryId=1&workspaceId=0&page=0&pageSize=50`.
- `GET /api/RepositoryHistory/GetCommit?repositoryId=1&workspaceId=0&sha=<SHA completo>`.
- `GET /api/RepositoryHistory/GetDiff?repositoryId=1&workspaceId=0&sha=<SHA completo>&path=<caminho codificado>`.

`workspaceId=0` consulta o catálogo global; um workspace informado deve estar ativo e conter o vínculo. A primeira página devolve `snapshot` e `hasMore`; páginas seguintes devem enviar o mesmo `snapshot`. Mudanças nas referências ou no HEAD invalidam a paginação com erro localizado 409: utilize **Atualizar** para reiniciar. Páginas têm até 100 commits, a interface solicita 50. Metadados e listas são limitados a 2 milhões de caracteres por comando, e os diffs a 200 mil caracteres/4 mil linhas. Saídas truncadas não são apresentadas como completas. Não há nova migration ou dependência.

### Identidade e paletas

A logo PNG fornecida é exibida no cabeçalho a partir de `src/frontend/src/shared/assets/branding`, preservando sua transparência e sem fundo aplicado por CSS. O favicon e o ícone para dispositivos Apple usam o PNG transparente de `src/frontend/public`. As versões SVG permanecem disponíveis nos assets originais, sem uso na interface atual.

O botão de tema no cabeçalho alterna entre **Cosmic Dark** e **Cosmic Light**, preservando a escolha no navegador (`gitcosmos.theme`). Cosmic Dark é o padrão para a primeira visita e para preferências inválidas. Uma escolha clara já salva é respeitada; trocar o padrão não apaga a preferência do usuário. O idioma também é persistido localmente (`gitcosmos.language`). A logo é apresentada diretamente sobre o fundo do cabeçalho nos dois temas.

A interface utiliza as paletas Cosmic Light e Cosmic Dark, com cores centralizadas nos tokens globais.

Todas as cores customizadas ficam em `src/frontend/src/shared/styles/tokens.css`: os tokens semânticos `--gc-*` reproduzem as paletas aprovadas para fundo, superfícies, texto, bordas, ações e estados Git. Os aliases `--color-*` conectam esses tokens à interface e ao preset PrimeVue. Cosmic Dark é a base de `:root`; `:root[data-theme='cosmic-light']` aplica o tema claro. Hover e escalas auxiliares são derivados dessas cores, sem valores fixos nos componentes. A classe `.dark` sincroniza o modo do PrimeVue. Alterações na paleta devem ser refletidas nos tokens globais e nos seus usos na interface.

## Execução integrada com frontend compilado

Neste modo, o ASP.NET Core serve a API e os arquivos estáticos do frontend no mesmo processo. Após preparar as dependências, execute:

```powershell
Set-Location C:\Repos\GitCosmos
.\scripts\Build.ps1
dotnet run --project .\src\backend\GitCosmos.API
```

O `Build.ps1` executa `npm run build`, compila o Vue em HTML, CSS e JavaScript, copia o resultado para `src/backend/GitCosmos.API/wwwroot` e compila a solução .NET. Acesse a aplicação em [http://127.0.0.1:5210](http://127.0.0.1:5210).

O Vue é executado no navegador. O Node.js é necessário para desenvolver e compilar o frontend, mas não precisa permanecer em execução para servir a versão já compilada. Esse modelo será a base para distribuir o GitCosmos como uma aplicação local única.

**O comando `dotnet run` não recompila o frontend automaticamente.** A porta `5210` apresenta a última versão copiada para `wwwroot`. Para atualizar essa versão após alterar o Vue, interrompa a aplicação, execute novamente `Build.ps1` e inicie a API. Para desenvolvimento contínuo, utilize os dois terminais e a porta `5173`.

## Atualização automática do estado local

Enquanto a interface estiver aberta, o backend monitora os arquivos e os metadados Git dos repositórios cadastrados, inclusive os que não estão expandidos no Explorer. Eventos são agrupados em janelas de **750 ms**, e somente os repositórios afetados têm o estado local consultado. A comunicação usa uma consulta de notificações que aguarda até 20 segundos no servidor, sem executar Git enquanto está ociosa. Worktrees também monitoram seus diretórios de metadados e o diretório Git compartilhado. Dados internos de objetos e locks do Git são ignorados pelo monitor; alterações no reflog de stashes são observadas.

Uma consulta geral ao iniciar e a cada **60 segundos** serve de segurança para eventos perdidos, pastas indisponíveis e falhas do monitoramento. Leituras por repositório são deduplicadas; o processamento das notificações é sequencial, e a API mantém o limite de concorrência de leituras Git. Falhas da conexão de notificações têm nova tentativa após cinco segundos; sessões e cursores permitem retomar após reinício do backend. Essas atualizações automáticas são locais e não executam fetch, pull ou push. Temporizadores e conexões de abas em segundo plano podem ser limitados pelo navegador.

As verificações automáticas não esvaziam nem remontam os painéis. O catálogo preserva os objetos cujo estado continua igual. Branches, remotes, tags e stashes permanecem visíveis durante consultas e só recebem dados diferentes. O Histórico compara o snapshot de referências/stashes: se ele não mudou, mantém linhas, detalhes, acordeão, paginação, expansão de merges e scroll. Alterações apenas em arquivos locais não fazem o Histórico reiniciar. Se houver commits ou referências novos, atualiza em segundo plano as páginas já carregadas e preserva o commit selecionado enquanto ele continuar disponível. A aplicação de mudanças no Histórico aguarda o fechamento de um menu de commit aberto.

Em Alterações locais, a comparação da lista não depende apenas dos contadores. O diff selecionado também é conferido para detectar novas edições no mesmo arquivo; conteúdo idêntico mantém o componente e a seleção de linhas. Atualizações aguardam operações de edição e menus de arquivo abertos. Respostas antigas, erros e cancelamentos preservam os dados conhecidos. A checagem de segurança de 60 segundos continua funcionando em segundo plano, sem recarregar visualmente a página quando nada mudou.
A seta ao lado de **Fetch**, somente na página do repositório, oferece **Atualizar somente estado local**, sem acesso aos remotes. O clique principal continua fazendo Fetch e atualização de estado. O cabeçalho redundante de atualização do Histórico foi removido. Atualizações locais preservam os rascunhos de commit e a seleção de arquivo enquanto ele existir, e aguardam operações de edição em andamento. O Histórico preserva o commit selecionado e seus filtros ao receber notificações locais.

No sidebar, o botão com SVG de Fetch fica ao lado do nome de cada repositório e reúne **Fetch e atualizar estado**. Não há botões de atualização ou Fetch duplicados dentro de Branches, Remotes ou Stashes; falhas de leitura oferecem apenas **Tentar novamente**. O clique consulta os remotes configurados e faz fetch de cada um sequencialmente, usando a pré-validação/token do backend, sem force, prune ou repetição automática. Ao concluir ou falhar parcialmente, atualiza estado e recursos conhecidos. Repositórios sem remote ainda têm seu estado local atualizado. Chamadas concorrentes para o mesmo repositório, mesmo por workspaces diferentes, são deduplicadas. Uma atualização manual substitui uma consulta de estado anterior ainda em andamento para evitar aplicar dados anteriores ao fetch.

Na página do repositório, **Fetch**, **Pull**, **Push** e **Console** são botões quadrados com os SVGs fornecidos e o nome abaixo. Fetch reúne a atualização de estado e a consulta remota; Pull e Push usam os diálogos de revisão e confirmação existentes. Pull usa o upstream da branch atual, que deve estar configurado, e mantém o comportamento fast-forward only. A atualização após as ações preserva o formulário montado e seu rascunho de commit.

**Console** abre um diálogo com as ferramentas instaladas reconhecidas: Git Bash e PowerShell (PowerShell 7 preferido quando disponível, com fallback para Windows PowerShell). Após a escolha e confirmação, abre uma janela visível na raiz local cadastrada do repositório. O backend resolve e valida o caminho por ID e workspace; o navegador envia apenas o identificador da ferramenta, sem executável, caminho ou comando livre. PowerShell inicia sem carregar profiles, mantendo o diretório solicitado. A abertura é local e não depende de Node no ambiente integrado.

Repositórios com arquivos alterados (incluindo staged, untracked ou conflitos) e todos os workspaces que os contêm recebem nome e bolinha na cor escolhida no menu de contexto. Sem escolha personalizada, o padrão permanece o laranja dos títulos. O destaque desaparece após uma consulta bem-sucedida indicar ausência de alterações. Falhas mantêm o último estado conhecido e apresentam erro; ahead/behind sem alterações de arquivos não produz esse destaque. O sidebar, catálogo, Mission Control, lista de workspaces e dashboard compartilham essas informações. A atualização preserva rascunhos e seleções. Um diff aberto só recebe novo conteúdo quando a comparação detecta uma alteração real.

## Redimensionamento dos painéis

Nomes de branches locais e remotas ficam em uma única linha com reticências quando o sidebar é estreito. Ao passar o mouse sobre a branch, o tooltip mostra o nome completo seguido do hash completo do commit na ponta da branch.

Arraste as divisórias para ajustar a largura do Explorer, a divisão entre árvore de arquivos e diff, a divisão entre Unstaged/Staged e as alturas dos painéis de alterações, grafo e detalhes de commit. As divisórias podem receber foco com Tab: use as setas para ajustar e Home/End para os limites. Os tamanhos ficam salvos no navegador. A página mantém títulos, indicadores, botões e rolagem; os cards de contadores não são redimensionados. Em telas estreitas, a divisão lateral fica oculta e os painéis de alterações são empilhados.

## Testes e cobertura

Execute manualmente, na raiz, após restaurar as dependências:

```powershell
Set-Location C:\Repos\GitCosmos
.\scripts\Test.ps1
```

Os testes unitários devem atingir no mínimo 95% de linhas e branches em backend e frontend. Os catálogos estáticos em `src/core/i18n/translations` são omitidos do relatório de cobertura porque não possuem itens executáveis contabilizados (0/0). Os testes de idiomas, consistência das chaves e mensagens dos componentes continuam ativos; os limiares de cobertura não foram reduzidos. O script falha se os testes ou a cobertura não passarem. Relatórios: `artifacts/coverage/backend` e `src/frontend/coverage`. A CI usa os mesmos scripts e publica os relatórios.

Por preferência do responsável, agentes devem fornecer esses comandos para execução manual, sem iniciar testes automaticamente. A CI continua validando builds e cobertura nos pushes e pull requests.

O backend serializa as coleções/classes do xUnit por configuração explícita em `xunit.runner.json` e no assembly, com um único worker. O `-m:1` controla somente o MSBuild e não substitui esse limite. Isso evita disputar recursos entre os muitos processos das fixtures com Git real durante a instrumentação de cobertura. Os testes que iniciam operações concorrentes explicitamente dentro do próprio caso continuam verificando concorrência; os timeouts da aplicação não são ampliados.

O script mostra os casos concluídos no console e salva `artifacts/coverage/backend/backend.trx`. O [diagnóstico do xUnit](https://xunit.net/docs/config-xunit-runner-json) avisa quando um caso fica em execução por mais de 30 segundos; isso é um aviso, não uma falha automática. Se a execução ficar bloqueada por três minutos, o [watchdog do VSTest](https://learn.microsoft.com/dotnet/core/tools/dotnet-test-vstest) encerra a sessão e gera `*Sequence*.xml` sob `artifacts/coverage/backend`, sem coletar dump de memória. Envie o aviso e esse arquivo para identificar o caso interrompido. Uma suíte serial pode demorar mais, e ausência de erros no console antigo não comprovava ausência de testes em execução.

Os comandos de preparação executados pela fixture compartilhada têm limite de 60 segundos, não abrem prompts de credenciais e desativam assinatura somente por processo. Um timeout encerra a árvore do processo e informa a operação, sem retry nem modificação da configuração global. Esses limites pertencem ao ambiente de testes e não alteram os timeouts do produto.

Os cenários com Git real de branches, worktrees, rebase, recuperação de merge e edição de commits estão separados por comportamento, em repositórios temporários independentes. As fixtures configuradas gravam identidade, finais de linha e assinatura diretamente na configuração do próprio repositório temporário, evitando vários subprocessos de preparação. FSMonitor e manutenção automática ficam desativados nesses repositórios para impedir interferência de configurações globais da máquina. Nenhuma dessas configurações altera os repositórios cadastrados no aplicativo.

Na limpeza da fixture compartilhada, um arquivo auxiliar de SQLite que desaparecer entre a enumeração e a normalização dos atributos é considerado já removido. Somente `FileNotFoundException` dessa etapa é tratada; falhas de acesso, compartilhamento e exclusão da pasta continuam sendo reportadas. Os testes de regressão reproduzem essa condição sem depender de concorrência ou de processos Git adicionais.

O frontend usa o pool `threads` do Vitest com um único worker, sem paralelismo entre arquivos e com isolamento por arquivo. Essa configuração evita depender da inicialização de um processo Node separado para cada arquivo no Windows. Se um worker não iniciar, a execução está incompleta: os percentuais de cobertura dessa rodada não representam a suíte inteira.

## Organização

Os ícones da interface usam [Material Icons do Google](https://developers.google.com/fonts/docs/material_icons), com fonte hospedada no próprio aplicativo para funcionar offline. O componente compartilhado `MaterialIcon` fica em `src/frontend/src/shared/components/material-icon`; a fonte e sua licença Apache 2.0 ficam em `src/frontend/src/shared/assets/fonts/material-icons`. Os ícones decorativos herdam as cores do tema e os controles preservam seus rótulos acessíveis traduzidos.

- `src/backend`: API, Application, Domain e Infrastructure.
- `src/frontend/src`: app, core, features, layout e shared.
- `tests`: testes unitários backend.
- `scripts`: build e validação.

SQLite e EF Core possuem o modelo inicial de Workspace, GitRepository e WorkspaceRepository. A API aplica migrations pendentes automaticamente antes de aceitar requisições, sem recriar o banco. A conexão padrão usa `Data Source=gitcosmos.db`, relativa ao diretório de trabalho do processo. Para fixar o local, configure `ConnectionStrings__GitCosmos` com caminho absoluto. O relacionamento permite compartilhar repositórios entre workspaces e impede vínculos repetidos; esses vínculos já podem ser gerenciados pela interface e pela API. O MVP usa Git CLI, respeita a autenticação já configurada no computador e não requer Azure ou Docker.

Licença MIT. Consulte [LICENSE](LICENSE).

## Menus do Explorer e cores

O sidebar mantém apenas o ícone principal de Fetch junto ao nome do repositório. A seta com a opção de atualização exclusivamente local fica na barra de ações da página. A listagem do Mission Control compartilha as colunas entre as linhas, mantendo branches, estado e contadores alinhados mesmo quando os textos de estado têm larguras diferentes. Nomes longos de branches na listagem têm reticências e tooltip.

Clique com o botão direito no título de um grupo para acessar:

- **Branches:** criar branch, selecionar branches locais inativas e ordenar alfabeticamente, em ordem inversa ou por uso recente.
- **Remotes:** adicionar remote e ordenar suas referências pelos mesmos critérios. Adicionar remote configura o Git local; o Fetch continua explícito.
- **Tags:** criar tag e ordenar a listagem. Clicar numa tag seleciona seu commit no Histórico.
- **Submódulos:** adicionar por URL HTTP(S), SSH ou Git e pasta relativa dentro do repositório; atualizar os submódulos configurados para os commits registrados no índice. A atualização usa `--init --checkout`, sem `--remote`, `--recursive` ou `--force`. Submódulos com alterações locais impedem a operação. Pastas externas, links e protocolos `file`/`ext` são recusados. As ações passam por revisão e confirmação; a adição pode preparar a entrada do submódulo e `.gitmodules`, conforme o Git nativo. Referência: [documentação de submódulos do Git](https://git-scm.com/docs/git-submodule).

A seleção de branches inativas usa a data do commit na ponta da branch, com prazo configurável e padrão de 90 dias; exclui a branch atual e branches em uso por worktrees. Selecionar não exclui branches. A ordenação e as referências visitadas no GitCosmos ficam no navegador, por repositório e grupo. Uso recente considera navegação no próprio GitCosmos.

O menu do nome do **repositório** oferece console, Explorador de Arquivos, nome de exibição, movimentação entre workspaces e remoção de vínculos. Remover um, os outros ou todos os repositórios de um workspace exige confirmação e preserva pastas e histórico Git; eles continuam no catálogo. Mover adiciona o vínculo no destino antes de remover o vínculo na origem. Se uma etapa falhar, a lista é atualizada para mostrar os vínculos confirmados, sem apagar ou mover pastas. O nome de exibição é um alias salvo neste navegador; não renomeia a pasta nem o remote.

O menu do **workspace** permite abrir, renomear, expandir/recolher seus repositórios e escolher cor. **Não oferece exclusão nem remoção de workspace**; o gerenciamento dessas ações permanece na página própria. Repositórios e workspaces têm cores independentes, escolhidas entre tokens globais da paleta e persistidas no navegador; o botão de limpar restaura o padrão do tema. Os menus também podem ser abertos por `Shift+F10` ou pela tecla de menu de contexto.

## Ações de commits e stashes

O botão direito em uma linha do Histórico oferece criação de branch/tag naquele SHA, checkout destacado, cherry-pick, revert, reset, patch, comparação com alterações locais e cópia do SHA/informações. Commits já pertencentes ao histórico do branch atual oferecem o submenu de rebase interativo e ações rápidas de mensagem, edição, squash/fixup no pai e descarte. Commits externos à ancestralidade atual também oferecem rebase do branch atual para aquele ponto.

Mutações usam token do estado e nova validação sob o bloqueio do diretório Git compartilhado antes de executar; essa preparação é interna nos formulários de envio único. Operações que alteram o histórico requerem branch atual e árvore de trabalho limpa; o Reset permite Soft/Mixed/Hard e exige digitar o SHA completo. O modo é escolhido no próprio formulário de Reset. Cherry-pick/revert de merges exigem escolher o pai principal. Nenhum desses fluxos faz push automático ou habilita force push.

Rebase interativo e ações rápidas ficam limitados a intervalos lineares de até 200 commits, sem merges no intervalo; branches publicadas recebem aviso. Editar interrompe o rebase para alteração do commit. Stage/Unstage de arquivos e Commit com Amend são permitidos no ponto de edição identificado pelo Git, sem Push; depois use Continuar ou Abortar. Conflitos de merge, rebase, cherry-pick e revert usam o resolvedor e os controles de recuperação existentes. A API não tenta resolver, continuar ou abortar automaticamente.

O menu de **stash**, no sidebar e no grafo, oferece aplicar, renomear, salvar como patch e excluir. Duplo clique abre o formulário único de aplicação. Aplicar usa `stash apply --index` e oferece remover o stash somente após aplicação bem-sucedida; conflitos preservam a entrada. O dialog mostra origem e destino, indicando origem desconhecida ou detached HEAD quando aplicável. Exclusão usa confirmação sem digitação da referência. Renomear preserva árvore e pais em um novo objeto, registra-o com store e remove a entrada anterior; uma falha parcial pode manter uma entrada duplicada, que deve ser conferida antes de repetir. A leitura usa SHAs e a ordem real do reflog, sem depender do formato de data do Git.

Patches e comparações são leituras locais limitadas a dois milhões de caracteres, sem truncamento silencioso. A comparação mostra os arquivos rastreados diferentes entre o commit e a árvore de trabalho, com seleção individual para o diff. Arquivos não rastreados não são incluídos implicitamente nessa comparação.

## Diagnóstico de falhas Git

Falhas de Push/Fetch e outras operações passam a distinguir resolução DNS, conexão, autenticação/permissão, rejeição por divergência e hooks. Quando o Git retorna um erro operacional, a interface abre o diálogo **Erro do Git** com a saída de diagnóstico do próprio comando. A resposta limita o tamanho do texto e remove credenciais embutidas em URLs, cabeçalhos de autorização e atribuições de tokens/senhas. Falhas de autenticação continuam no fluxo de recuperação de perfil. Uma falha de envio não apaga um commit local, e não provoca repetição automática de Push.

### Tags, submódulos e cherry-pick

Cherry-pick, criação de tag e adição de submódulo usam um único formulário: o botão da ação prepara/revalida e executa, sem abrir uma segunda confirmação. Cherry-pick permite criar o commit automaticamente ou somente aplicar as alterações no índice, além de anexar a origem à mensagem. A indicação de conflitos vem de uma prévia do Git; se a verificação não estiver disponível, a interface apresenta estado desconhecido.

A criação de tag gera uma tag anotada no ponto selecionado. A mensagem é opcional; quando vazia, o nome da tag é usado na anotação. Push é opcional e permite escolher o remoto. Se a publicação falhar, a tag local é preservada e a mensagem orienta publicar essa tag sem repetir a criação. O menu de uma tag permite checkout do commit, detalhes, Push, merge/rebase normal ou interativo na branch atual, criação de branch/tag, exclusão local e cópia do nome. A integração usa explicitamente `refs/tags/...`, sem confundir uma branch com o mesmo nome. Excluir uma tag local não a exclui do remoto.

Ao adicionar submódulos, **Buscar submódulos aninhados** habilita a atualização recursiva após a adição. O menu de cada submódulo permite abrir o repositório filho no GitCosmos, console, Explorer ou VS Code instalado, abrir histórico, atualizar, mover, excluir, adicionar outro submódulo e copiar caminhos. Abrir o filho reutiliza seu cadastro global e não cria um vínculo implícito no workspace do pai. Caminhos são resolvidos somente entre submódulos cadastrados. Mover e excluir usam Git, preservando a consistência de `.gitmodules` e do índice; alterações locais, arquivos ignorados e operações pendentes bloqueiam essas ações. As mudanças de metadados ficam preparadas para commit no repositório pai. Atualizar mantém a revisão referenciada pelo pai, sem avançar automaticamente para a ponta remota. Console e editor são descobertos no computador e não são instalados pela aplicação.
### Formulários de operações Git

Criar/renomear/excluir branch, criar worktree, configurar/remover tracking, rebase normal/interativo e ações sobre commits usam uma única janela com envio direto. A troca de branch local/remoto executa sem janela de confirmação; se falhar, apresenta o erro e permite uma tentativa manual. O commit normal usa a mensagem/descrição da área de commit sem abrir revisão. Erros continuam abrindo uma janela, preservando o rascunho. Amend e Commit and Push mantêm a revisão existente. Clonagem e resolução de conflitos também preservam seus fluxos.

Criar branch oferece **trocar após criar**, marcada por padrão; desligada, cria somente a referência. Excluir branch oferece excluir também o remoto correspondente quando existe upstream remoto; essa escolha é explícita, usa lease para a referência remota e não força exclusão de branch local não mesclada. Se somente a exclusão remota falhar, a mensagem informa que a referência local já foi excluída. A criação de worktree aceita a origem, nome de uma nova branch e caminho de destino ainda inexistente; selecionar pasta escolhe a pasta pai e compõe uma nova subpasta com o nome informado.

Rebase normal oferece autostash opt-in, realizado pelo Git; arquivos não rastreados não são guardados por essa opção. Conflitos continuam exigindo resolução manual. O rebase interativo carrega os commits ao abrir, permite reordenar/escolher ações e consultar Commit, Changes e File Tree na mesma janela. Antes de executar, revalida a lista e bloqueia execução se o estado mudou. Oferece `--update-refs` opt-in e criação de backup, inicialmente marcada, em `gitcosmos/backup-<token>`, preservado mesmo se o rebase falhar. A prévia de cherry-pick só informa ausência de conflitos quando a verificação nativa fornece resultado válido. Os dialogs usam ícones contextuais Cosmic Violet e cores dos temas Cosmic.

Ainda têm duas etapas: fast-forward, adicionar remoto, atualizar todos os submódulos pelo grupo, continuar/abortar operações pendentes, Amend, Commit and Push, clonagem e resolução de conflitos. A configuração e as confirmações internas da API não acrescentam telas aos demais formulários.

O editor interno de conflitos oferece duas versões de origem e um resultado editável, seleção por região ou arquivo inteiro, combinação na ordem escolhida e navegação entre conflitos. O contador indica as resoluções concluídas; confirmar prepara somente o arquivo escolhido, sem continuar merge/rebase automaticamente. Conflitos add/add e delete/delete também são identificados como conflitos na árvore de alterações locais. O rebase interativo preserva as mensagens de Reword ao continuar após pausa Edit ou conflito. A validação manual desses cenários não substitui os testes unitários e o gate de cobertura.

A resolução externa usa o modo Merge do VS Code ou o `vsDiffMerge.exe` instalado com o Visual Studio. Salvar no editor altera o arquivo de trabalho; ao retornar, atualize o resolvedor e escolha preparar o arquivo atual já resolvido. A preparação e a continuação do merge permanecem ações explícitas.

### Editar remoto

Clique com o botão direito no nome de um remoto (por exemplo, origin) ou em uma de suas branches e escolha **Editar remoto**. A janela única permite alterar nome e URL e oferece **Testar conexão**. O teste consulta a URL preenchida com ls-remote sem salvar a configuração, fazer fetch ou atualizar referências. A edição usa os comandos nativos remote rename/set-url, com revalidação do token do estado antes de executar. Uma URL de Push configurada separadamente é preservada. Falhas não provocam repetição automática; uma falha de URL após renomeação informa que o nome já mudou.

O diálogo usa o perfil efetivo do contexto, permite alterar a política do workspace/repositório e testar a conexão com essa identidade. Credenciais permanecem no Git Credential Manager ou SSH da máquina; nomes de perfis e IDs não são credenciais. URLs com senha embutida continuam rejeitadas e senhas de URLs legadas são removidas da resposta exibida.

### Perfis de publicação por contexto — Milestone 4

O perfil definido no **workspace tem prioridade sobre o perfil do repositório**. O mesmo repositório pode usar perfis diferentes conforme o workspace de onde a operação foi iniciada. Fora de um workspace, aplica-se o perfil do repositório. Sem perfil específico aplicável, utiliza-se a configuração Git global da máquina. Se o workspace definir explicitamente o uso da configuração global, essa escolha também tem prioridade sobre o perfil do repositório.

| Contexto da operação | Configuração | Perfil usado |
|---|---|---|
| Repositório fora de workspace | Repositório com perfil A | A |
| Mesmo repositório no Workspace 1 | Workspace com perfil B | B |
| Mesmo repositório no Workspace 2 | Workspace com perfil C | C |

A resolução do perfil é feita por operação, considerando o workspace informado e seu vínculo com o repositório. Uma operação em um workspace não deve sobrescrever a configuração permanente de outro workspace ou do repositório compartilhado. A interface identifica o perfil efetivo usado. Identidade do commit (nome/e-mail) e autenticação no remoto são configurações distintas; definir o autor não concede permissão no servidor Git.

Quando o Git retornar falha identificada de autenticação ou permissão, o sistema mostra o erro e o perfil efetivo, oferecer a seleção entre os perfis cadastrados e permitir **Cadastrar novo perfil**, abrindo a janela de criação. O fluxo preserva o contexto da ação para que o usuário possa retornar após o cadastro. Não há troca silenciosa de perfil nem nova tentativa automática. Antes de uma tentativa solicitada pelo usuário, o estado do repositório é revalidado, inclusive para evitar repetir uma parte já concluída de uma operação. Uma escolha alternativa para a tentativa não altera permanentemente o perfil do workspace/repositório sem uma ação explícita de configuração.

Em **Configurações → Perfis Git**, cadastre nome do perfil, nome/e-mail do autor e um modo de autenticação: configuração da máquina, HTTPS com host/usuário ou SSH com caminho de uma chave privada existente. A janela reutilizada após falhas permite criar um perfil sem abandonar o contexto da operação. Perfis em uso precisam ser desvinculados antes da exclusão; edição e exclusão verificam a revisão para evitar sobrescrever mudanças concorrentes.

A seção de atribuições permite configurar workspace e repositório separadamente. Também há um seletor de política nas páginas de workspace/repositório e na edição do remoto. Quando aberto dentro de um workspace, esse seletor configura a política **do workspace**, e indica sua prioridade. Escolha **Herdar** para remover a política própria ou **Configuração da máquina** para uma escolha explícita. Sem política, o Git mantém sua configuração existente, inclusive opções locais; a escolha explícita de máquina aplica o nome/e-mail global àquela execução. A configuração de credenciais da máquina continua disponível em ambos os casos.

HTTPS exige Git Credential Manager/credential helper configurado e credenciais autorizadas para a conta e o caminho do repositório. O perfil informa host e usuário ao Git por processo, inclusive quando a URL tem outro usuário embutido; não concede acesso ao servidor nem realiza login OAuth próprio. SSH utiliza o cliente/agent da máquina e a chave indicada, sem copiar ou ler seu conteúdo. Nome/e-mail identificam os commits novos; replays preservam o autor original e usam o perfil como committer. Nenhuma senha, PAT ou conteúdo de chave é guardado no SQLite.

A escolha alternativa após erro vale somente para o mesmo contexto e tipo de ação, por até cinco minutos. Clique em **Usar perfil e voltar** e execute novamente a ação de forma explícita. Não altera atribuições persistentes, não faz retry automático e não abre uma segunda confirmação adicional. Após Commit and Push parcialmente concluído, a recuperação orienta executar somente Push; a tag criada com publicação malsucedida também é preservada. Alterar perfil/política/revisão invalida tokens preparados anteriormente.

### Inicializar repositório e remover remoto

Em **Adicionar repositório → Inicializar repositório**, escolha uma pasta existente e o nome da branch inicial. A pasta pode conter arquivos; eles são preservados e não são preparados nem commitados automaticamente. Pastas já pertencentes a um repositório, caminhos inválidos e links/junctions nos ancestrais são bloqueados. O novo repositório é registrado no catálogo ou no workspace escolhido. Se o registro falhar após o Git inicializar, a mensagem informa o resultado parcial e permite adicioná-lo depois; não há exclusão ou rollback da pasta.

Clique com o botão direito no nome de um remoto e escolha **Remover remoto**. Uma única confirmação remove sua configuração e referências de acompanhamento locais usando Git nativo; não apaga arquivos nem exclui o repositório ou branches no servidor.

A migration **GitProfiles** adiciona tabelas de metadados e atribuições ao SQLite e é aplicada pelo fluxo existente no início da API. Builds do backend e frontend foram verificados; testes, cenários Git em diretórios temporários e cobertura mínima de 95% aguardam execução manual. O checklist de validação da Milestone 4 permanece aberto até esses resultados.

## Cosmic Dialog System

Os botões primários preenchidos seguem o [Cosmic Button System](docs/cosmic-button-system.md): gradiente Cosmic Nebula idêntico nos dois temas, texto/SVG branco e Cosmic Ring branco no mesmo espaço do ícone. A biblioteca complementar integra 47 SVGs brancos e 25 novos coloridos, preservando as artes anteriores e as cores semânticas. O laranja normal `#EA580C` foi mantido por decisão explícita; seu contraste local com branco é 3,56:1, uma exceção à meta de 4,5:1 para texto pequeno. Hover/Pressed, foco e Disabled estão documentados no guia.

O feedback de processamento segue o [Cosmic Loading System](docs/cosmic-loading-system.md): Triple Planet em páginas/dialogs e Cosmic Ring em ações/estados individuais. Cargas bloqueantes usam overlay fosco com bloqueio de teclado, foco e interação; operações independentes mantêm feedback por repositório. Toda nova funcionalidade assíncrona deve implementar o indicador apropriado até a conclusão e a atualização da interface.

Mutações individuais possuem recibos transitórios consultáveis após perda de conexão, sem repetição automática. Na Milestone 7, os lotes passam ao executor do backend e ao histórico SQLite. O SignalR comunica alterações; a recuperação consulta snapshots e não repete comandos. A fila aceita até 16 lotes ativos/pausados. Cancelamento não desfaz efeitos já concluídos. Os testes e a cobertura deste incremento foram aprovados, com aceite final informado pelo usuário em 09/12/2026.

Todos os dialogs existentes usam a base Vue compartilhada sobre PrimeVue, com variantes **Cosmic Dialog** e **Cosmic Dialog Extended**. Cabeçalhos com ícones contextuais, ações alinhadas à direita, foco visível, rolagem interna e dimensões responsivas seguem a biblioteca visual oficial v3. Tokens e preferências Cosmic Dark/Light permanecem centralizados e preservados.

O rebase Extended apresenta tabela com seis ações por commit, autor/data/SHA, reordenação por arraste, botões e Alt+setas, seleção preservada por SHA, abas Commit/Changes/File Tree e divisória redimensionável. Reword permite mensagem completa por etapa e preserva os dados necessários para continuar após pausa/conflito; edit utiliza o fluxo existente de amend/continuar/abortar. Sequências inválidas são bloqueadas, há confirmação de histórico publicado e backup antes de iniciar.

Os comandos Git e planos são recolhíveis e copiáveis, com remoção de segredos. Nas operações de branches/commits/stashes/tags/remotes/submódulos, expandir a prévia prepara o plano no backend sem executar a operação e usa os mesmos construtores de argumentos do executor. Alterar opções renova a prévia aberta, e a execução revalida o token. A prévia de clonagem mostra URL e destino final pretendidos; a pasta temporária interna continua um detalhe da execução. Operações compostas podem usar referências cujo SHA só será conhecido durante a execução. Operações de arquivos/snapshot sem comando Git direto não exibem comandos fictícios. O erro Git mantém o diagnóstico técnico selecionável e copiável, sem repetição automática.

Revert oferece **Sem criar commit**, desmarcado por padrão. Submódulos permitem escolher branch ao adicionar, inicializar separadamente com download recursivo opcional e atualizar selecionando inicialização dos ausentes, recursão e busca da branch remota. Continuam as proteções de caminho, estado, protocolos, token e bloqueio de mutações. PR continua abrindo a página do provedor; tags permanecem anotadas e o stash mantém restauração do index obrigatória.

Testes unitários preparados para esses incrementos. Validação funcional e cobertura atual aguardam execução manual de `scripts/Test.ps1`; builds não substituem essa validação.
