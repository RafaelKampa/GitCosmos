# GitCosmos

[English](README.md) | [Português (Brasil)](README.pt-BR.md)

GitCosmos é um cliente Git para Windows que reúne seus repositórios em um só lugar. Organize projetos em workspaces, acompanhe históricos e alterações locais e execute operações em lote em vários repositórios pela mesma interface, incluindo Fetch, Pull, Push, Checkout, Commit, Stash, Merge, Rebase e criação de tags.

Com contas e perfis por contexto, você pode trabalhar com projetos pessoais e profissionais usando a identidade adequada para cada workspace ou repositório. A interface oferece temas claro e escuro e suporte a português, inglês e espanhol.

O GitCosmos é um software de código aberto (open source), distribuído sob a licença MIT. O instalador Windows e o ZIP self-contained estão preparados na **Milestone 11 — Distribuição v0.1.0**. O aceite final de instalação e a publicação ainda estão pendentes; veja [distribuição](docs/distribution.md) e [arquitetura](docs/architecture.md).

## Como rodar

Para desenvolvimento, é necessário ter Git 2.38 ou superior no PATH, .NET SDK 10.0.300 (ou patch compatível com `global.json`), Node.js 24.21.0 e npm instalados.

Na primeira execução, restaure as dependências. Os comandos abaixo consideram o projeto em `C:\Repos\GitCosmos`:

```powershell
Set-Location 'C:\Repos\GitCosmos'
dotnet restore .\GitCosmos.slnx
Set-Location 'C:\Repos\GitCosmos\src\frontend'
npm ci
```

Compile e inicie a aplicação:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
if ($LASTEXITCODE -eq 0) {
    dotnet run --project .\src\backend\GitCosmos.API
}
```

O endereço padrão é [http://localhost:5210](http://localhost:5210). Se essa porta estiver ocupada, o GitCosmos escolhe outra até 5309 e abre automaticamente a janela de aplicativo no endereço correto.

## Detalhes técnicos

- **Backend:** .NET 10, ASP.NET Core, Clean Architecture, EF Core e SQLite.
- **Frontend:** Vue 3, TypeScript, Vite, Pinia e PrimeVue.
- **Integração Git:** Git CLI, perfis por workspace/repositório e credenciais fora do banco de dados.
- **Execução local:** a API serve a interface compilada e escuta somente em loopback.
- **Qualidade:** testes unitários de backend e frontend, com cobertura mínima de 95%.
- **Licença:** MIT.

## Roadmap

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

### Milestone 6 — Operações coletivas

- [x] Seleção de repositórios e estrutura visual dos atalhos de operações em lote.
- [x] Fetch All / Fetch dos repositórios selecionados.
- [x] Pull All / Pull dos repositórios selecionados.
- [x] Push All / Push dos repositórios selecionados.
- [x] Checkout All / Checkout dos repositórios selecionados.
- [x] Pré-validação e revisão das operações por repositório no lote.
- [x] Resultado por repositório, sucessos parciais e continuação controlada após falhas.
- [x] Ordem de execução por contexto, com arraste de Cards e setas na Lista, salva no navegador.
- [x] Validar manualmente os cenários coletivos possíveis com dois repositórios de teste.
- [x] Confirmar os testes e a cobertura das correções finais do frontend.

### Milestone 6.5 — Contas e autenticação por contexto (concluída e validada)

- [X] Conexão e listagem de repositórios com duas contas GitHub e uma Azure já conectadas pelo usuário.
- [X] Cancelamento do dialog GitHub antes/depois de gerar código, sem cadastrar outra conta.
- [X] Falha de rede navegador–backend no login (Offline somente na aba), mensagem de erro sem cadastro/repetição e restauração da conexão. A validação complementar de queda backend–provedor foi incluída no aceite do usuário.
- [X] Perfil HTTPS temporário associado a uma conta, identidade efetiva no workspace Teste e Fetch no GitCosmosTest1 sem erro exibido; restauração do vínculo original e remoção do perfil temporário.
- [X] Configuração explícita da máquina no workspace de teste, com mudança visível da identidade efetiva.
- [X] Textos de contas em pt-BR/es/en, alternância Light/Dark e fotos circulares Gravatar dos perfis, com indicação da origem e link.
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

### Milestone 7.5 — Workspace unificado e novas operações em lote (concluída e validada)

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

### Milestone 8 — Central de configurações, preferências e navegação (concluída e validada)

- [x] Organizar configurações gerais em seções/cards; expandir os dialogs de workspace e repositório, indicando a origem e a herança de cada valor.
- [x] Manter ações Git e controles de visualização em menus próprios; engrenagens abrem configurações com animação discreta, acessível e compatível com movimento reduzido, sem deslocar o conteúdo da página.
- [x] Centralizar atalhos para abrir, inicializar e clonar; implementar busca rápida de repositórios, workspaces e comandos.
- [x] Definir e implementar navegação por abas internas, abertura/fechamento e restauração de abas, sem confundir fechar aba com remover cadastro.
- [x] Cadastrar pastas padrão para descoberta de repositórios e destino de clonagens.
- [x] Configurar fonte dos diffs, exibição opcional de sinais de adição/remoção (desativados por padrão), destaque de sintaxe e largura de tabulação.
- [x] Configurar ordem topológica/por data, indicadores de alterações, labels compactas e substituição de espaços em nomes de branches.
- [x] Configurar comprimento do assunto, guia de coluna e correção ortográfica das mensagens; templates globais/por contexto e opção de Signed-off-by.
- [x] Ler/editar explicitamente identidade Git global, diferenciando-a dos perfis por contexto, e oferecer configuração de avatares.
- [x] Cadastrar ferramentas externas de diff/merge e shell padrão, com caminhos e argumentos validados, preservando as ferramentas já detectadas.
- [x] Configurar links de issues globais e por contexto.
- [x] Adicionar controles para alterações locais/todos os commits, localizar HEAD, ocultar detalhes/tags/stashes, recolher merges e filtrar a branch ativa, preservando seleção e rolagem.
- [x] Configurar branch principal e preferência de merge sem fast-forward por contexto.
- [x] Integrar preferências de fetch automático ao executor da Milestone 7, separadas do monitoramento local e sem executar mutações de publicação implicitamente.
- [x] Validar persistência, herança, pt-BR/es/en, Cosmic Dark/Light, teclado e movimento reduzido, com testes e cobertura exigidos.

### Milestone 9 — Operações Git avançadas

- [x] Inicializar Git Flow: detectar disponibilidade e configurar branches de produção/desenvolvimento e prefixos; planejar separadamente o ciclo completo de features/releases/hotfixes.
- [x] Git LFS: detectar disponibilidade, configurar padrões em .gitattributes, consultar locks e executar fetch/pull/prune/desinicialização com progresso, avisos e confirmações adequadas.
- [x] Aplicar patches com seleção, prévia, validação e tratamento de falhas; preservar a exportação já existente.
- [x] Bisect guiado com revisão boa/ruim, acompanhamento, resultado e encerramento.
- [x] Visualizar Reflog e commits não alcançáveis, distinguindo eventos do histórico comum.
- [x] Consultar histórico por primeiro pai com paginação e grafo consistentes, além do recolhimento visual existente.
- [x] Configurar atualização de submódulos após checkout e publicação após commit como opções explícitas, sem repetição automática e com resultado de cada etapa.
- [x] Clonagem: escolher branch inicial e incluir submódulos, com seus novos dialogs implementados nessa etapa. Referência visual: **Cosmic Dialog System v3**, operação **Clonar repositório**; reutilizar a base em `src/frontend/src/shared/components/cosmic-dialog`.
- [x] Revisar estratégias Merge/Rebase no Pull; até lá, preservar fast-forward only.
- [x] Revisar Fetch com Prune e todos os remotes; não habilitar antecipadamente.
- [x] Configurar inclusão de tags no fetch.
- [x] Expandir Branches automaticamente ao expandir um repositório no sidebar, permitindo que o usuário recolha o submenu.
- [x] Validar os fluxos avançados, dependências ausentes, cancelamento, conflitos e efeitos parciais com testes e cobertura exigidos.

### Milestone 10 — Estatísticas e exploração visual

- [x] Estatísticas por período: commits por mês/contributor, totais e participação, com filtros e métricas definidos.
- [x] Agregação opcional por workspace, distinguindo repositórios e evitando duplicidade de commits compartilhados.
- [x] Treemap navegável com referência selecionada, métrica explícita dos blocos e integração ao histórico/autores do arquivo; não substituir a File Tree existente.
- [x] Validar repositórios grandes, desempenho, estados vazios, cancelamento e acessibilidade das visualizações, com testes e cobertura exigidos.

### Milestone 11 — Distribuição v0.1.0

- [x] Documentação de desenvolvimento, arquitetura de pastas, execução e testes no README.
- [x] Build de produção do frontend e execução integrada com o backend.
- [x] Empacotamento Windows e build self-contained com runtime .NET incluído.
- [x] Fluxo de instalação/distribuição para o usuário final.
- [x] Detectar, selecionar e validar a instalação do Git utilizada pelo aplicativo.
- [x] Diagramas de arquitetura e documentação final da versão.
- [x] Validar testes unitários com cobertura mínima de 95% e verificações de integridade da distribuição.
- [ ] Validar encerramento pelo aplicativo, portas automáticas, janela de aplicativo, ícones e notificações das configurações com os testes e a cobertura exigidos.
- [ ] Validar encerramento ao fechar a janela dedicada do aplicativo, sem afetar recargas da página ou janelas pessoais do navegador.
- [ ] Aceite final do MVP, instalação e atualização.
- [ ] Publicação da versão v0.1.0.

### Escopo adicional e exclusões

- [ ] Integração opcional com OpenAI para sugerir mensagens de commit: subetapa futura com autorização explícita de envio, prévia dos dados e armazenamento seguro das credenciais, sem bloquear a prioridade de contas Git da 6.5.

### Evoluções após o MVP

- [ ] v0.2: exportar/importar workspaces em JSON portável e compartilhar configurações sem caminhos locais obrigatórios.
- [ ] v0.2: perfis de branches.
- [ ] v0.3: snapshots de conjuntos de repositórios, registro de SHAs e restauração protegida do conjunto.
- [ ] v1.0: polimento, estabilidade e documentação para a versão estável.
- [ ] Avaliar colaboração, sincronização e recursos cloud opcionais após o MVP.
