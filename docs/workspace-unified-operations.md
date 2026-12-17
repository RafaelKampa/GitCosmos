# Milestone 7.5 — Workspace unificado e operações em lote

**Milestone concluída e validada em 10/12/2026.** Implementação entregue em 09/12/2026. O usuário confirmou a aprovação de todos os testes unitários e da cobertura após as correções finais de interface, notificações e indexação. A validação funcional utilizou GitCosmosTest1/2 e, mediante autorização adicional, os repositórios descartáveis de escala descritos abaixo. O aceite registra a confirmação do usuário, sem nova execução de suítes pelo agente ou publicação de percentuais não fornecidos.

O usuário confirmou a aprovação de todos os testes após os ajustes iniciais. A cobertura ainda apontou lacunas em `workspace-activity.store.ts` e `WorkspaceBatchPanel.vue`. Foram acrescentados testes de idioma nas requisições reais interceptadas, cancelamento de paginação e descoberta, lote parcialmente válido, resposta de submissão incerta e apresentação dos avisos de Merge/Rebase e dos caminhos do Stash. O usuário confirmou posteriormente a aprovação dos testes e da cobertura desse incremento. O mínimo de 95% e as exclusões permanecem inalterados.

## Navegação e leitura

### Incremento: criar branch em lote — validação pendente

Em **Operações do Workspace**, selecione **Criar branch**, escolha Todos ou Selecionados e informe o nome do novo branch. O campo **Branch de referência** usa o mesmo nome em cada repositório; esse branch precisa existir em cada origem revisada. Deixe o campo vazio para usar o branch atual de cada repositório, mesmo que os nomes sejam diferentes. A revisão informa referências inexistentes e outros erros por repositório, sem substituir a referência por outra silenciosamente; somente itens válidos são enviados ao executar.

O checkbox **Trocar para o branch após criar** controla a troca. Quando há alterações locais em algum repositório, as opções abaixo são exclusivas (radio buttons), com **Fazer stash e reaplicar no novo branch** selecionada inicialmente:

- **Criar o novo branch sem fazer checkout:** os repositórios com alterações locais mantêm o branch atual e seus arquivos. Repositórios limpos seguem o checkbox de troca.
- **Fazer stash e reaplicar no novo branch:** guarda alterações staged, unstaged e arquivos não rastreados, troca de branch e reaplica com o stage. O stash só é removido após sucesso e confirmação de que continua sendo a entrada salva.
- **Descartar alterações locais:** opção explícita com aviso; remove alterações rastreadas e arquivos não rastreados antes da troca, preservando arquivos ignorados e sem reset recursivo de submódulos. A revisão inclui o conteúdo dos arquivos no token para detectar alterações posteriores antes de executar.

As mesmas opções são usadas na criação individual a partir de branch local/remoto ou de um commit. Desmarcar a troca cria somente a referência e não executa stash ou descarte. Se o estado local ainda não estiver disponível no catálogo, as opções são apresentadas preventivamente; o backend revalida o estado real.

A criação ocorre antes das etapas de troca e reaplicação. Se uma etapa posterior falhar, o novo branch permanece e a falha é classificada como parcial, sem rollback ou repetição automática. Conflitos ao reaplicar preservam o stash e mostram seu SHA para recuperação manual. Uma revisão descartada não executa comandos Git.

Aceite deste incremento (não coberto pela aprovação histórica da milestone):

- [x] Com branches atuais diferentes nos dois repositórios de teste, conferir a resolução da referência vazia para cada branch atual e o novo branch apontando para seu HEAD original; repetir com uma referência comum explícita. Fluxo de serviço/API validado na rodada da preview.12.
- [x] Conferir na revisão o erro de branch de referência ausente e nome novo já existente, sem mutação nesses repositórios.
- [x] Testar as três políticas com ambos os repositórios alterados (staged/unstaged/não rastreados) e com apenas um alterado; conferir checkout independente, preservação do stage e exclusão do stash somente após sucesso.
- [x] Desabilitar a troca e conferir arquivos, stage e branches atuais preservados em todos os itens.
- [x] Provocar conflito na reaplicação e conferir novo branch existente, stash preservado, diagnóstico Git e ausência de repetição automática.
- [x] Em repositório descartável, selecionar descarte; depois revisar novamente, editar um arquivo e executar a revisão anterior: o estado alterado deve ser rejeitado antes do descarte.
- [ ] Repetir a criação individual a partir de branch local, referência remota e commit. Conferir radio buttons exclusivos, padrão stash, textos em pt-BR/es/en e preferência de tradução dos termos Git.
- [x] Executar testes unitários e confirmar cobertura mínima de 95% para o incremento. Aprovação manual confirmada pelo usuário em 17/12/2026.

Os cenários funcionais de API, políticas com um/ambos os repositórios alterados e distribuição estão registrados no [relatório da preview.12](milestone-11-validation.md). Na interface do workspace, confirmados referência opcional, checkout, radios exclusivos, padrão stash, aviso de descarte e exibição quando apenas um repositório tem alteração. A matriz visual da criação individual continua separada das aprovações de API.

- [x] Inspecionar o diálogo individual com alterações locais e confirmar os mesmos radios/padrão stash. Na preview.13, conferir tamanho fixo, alinhamento à esquerda e menor espaçamento entre radio e texto, sem executar criação apenas para testar CSS.

### Nomes, configurações e painéis do workspace

O nome de exibição definido no sidebar é aplicado também ao histórico (inclusive membros de lotes já carregados), às alterações locais, aos formulários/revisões de lote e ao acompanhamento das operações. Alterar o apelido atualiza a apresentação sem reler commits nem modificar o nome físico da pasta ou o registro de execução. O apelido do repositório continua salvo nas preferências deste navegador, como no sidebar. A engrenagem do repositório oferece um card para renomeá-lo; a engrenagem do workspace oferece o equivalente, atualizando seu cadastro pelo serviço existente. O título do workspace acompanha o nome atualizado no Explorer.

Os três seletores de **Configurar perfil por contexto** usam PrimeVue: tipo de contexto, contexto específico e política/perfil. Trocar o tipo limpa o contexto selecionado e mantém as regras de precedência existentes.

**Operações do Workspace** inicia recolhido. Operação e Escopo ocupam a primeira linha. O editor compartilhado apresenta mensagem e descrição para Commit/Tag. **Revisar lote**, abaixo dos repositórios, prepara a revisão. Após a revisão, **Executar lote** é a única ação que envia os itens aprovados; **Descartar revisão** permite voltar à edição sem executar. Cada repositório tem seus campos individuais, incluindo descrição. Commit envia assunto e corpo separados; Tag combina mensagem e descrição como anotação. Stash mantém seu campo de mensagem; Merge/Rebase/Aplicar Stash apresentam os campos pertinentes à operação.

Em **Alterações locais**, cada repositório inicia recolhido. Expandir abre sua lista Staged/Unstaged ao lado de seu próprio diff e formulário de commit. É possível manter vários repositórios abertos, com seleções e rascunhos independentes; recolher e expandir o mesmo painel preserva sua instância nessa tela. Os menus, staging por bloco/linha e resolução de conflitos continuam usando os componentes individuais do repositório.

Os separadores permitem redimensionar: altura do histórico, altura do detalhe do commit, largura entre árvore e diff, largura/altura do painel de alterações de cada repositório, proporção entre diff e formulário e proporção Staged/Unstaged. No modo Paralelo, o separador à direita do cabeçalho de cada trilha altera sua largura e realinha os nós e arestas. As dimensões são preservadas no navegador por workspace/repositório, sem afetar os outros painéis. Os separadores também aceitam setas do teclado e Home/End.

Os ajustes acima foram conferidos no Chrome headless, conforme os resultados abaixo. A complementação de coverage de `WorkspaceHistorySettings.vue` verifica requisições substituídas: a conclusão de uma leitura/gravação antiga não pode encerrar o carregamento nem alterar o resultado da requisição atual.

### Histórico de operações sob demanda

O botão **Histórico de operações**, junto de Revisar/Executar/Descartar revisão em **Operações do workspace**, abre a lista existente em um painel inferior. O histórico não fica mais montado permanentemente embaixo da página. A lista mantém filtro de workspace, atualizações, paginação, diagnósticos e controles das execuções.

Arrastar o divisor superior para cima aumenta a altura do painel; arrastar para baixo a reduz. A dimensão é salva por workspace no navegador. O divisor também aceita teclado (setas, Home e End). O botão de abrir em dialog, no canto superior direito, substitui o painel pelo **Cosmic Dialog Extended**; somente uma lista fica visível. Fechar o dialog mantém o painel inferior fechado, e o botão Histórico de operações permite abri-lo novamente. Fechar a visualização não cancela nem reinicia operações. Trocar de workspace fecha a visualização do contexto anterior.

Validação manual deste ajuste:

- [ ] Abrir o histórico pelo botão junto à revisão e conferir as execuções do workspace.
- [ ] Arrastar o divisor para cima/baixo, usar teclado e reabrir a tela para conferir a altura preservada.
- [ ] Abrir em dialog, conferir que o painel inferior desapareceu e que os controles/resultados continuam disponíveis.
- [ ] Fechar o dialog e reabrir pelo botão, sem duplicação da lista nem interrupção das operações em andamento.

### Ações de transporte no cabeçalho do workspace

Fetch Todos, Pull Todos, Push Todos e Checkout Todos ficam no cabeçalho, disponíveis nas abas Histórico, Alterações locais e Repositórios. O botão principal inclui todos os repositórios na ordem de execução salva. A seta de Fetch permanece disponível e contém **Atualizar somente estado local**. Quando há seleção válida, esse menu também oferece **Fetch selecionados**, e as setas de Pull, Push e Checkout aparecem com **Pull selecionados**, **Push selecionados** e **Checkout selecionados**, respectivamente. A seleção inclui os IDs válidos mesmo quando ocultos por filtros. **Resultados do lote** reabre a revisão/resultados desse workspace. A revisão continua obrigatória antes da execução.

A listagem do workspace mantém somente **Selecionar todos os repositórios visíveis** nessa linha. Contador, seletor de escopo e ações duplicadas foram retirados dela. A atualização local fica somente no menu de Fetch, acessível mesmo sem seleção. Todos os botões principais do cabeçalho, inclusive Repositórios e Resultados do lote, têm o mesmo tamanho quadrado. A listagem global permanece independente.

Erros de revisão e ausência de alterações continuam apresentados por repositório, sem bloquear os itens prontos. A submissão inclui somente planos válidos sem erro; nenhum item pronto mantém a execução indisponível. Resultados incertos de mutações já iniciadas continuam exigindo conferência, sem repetição automática.

Validação manual deste ajuste:

- [ ] Conferir os quatro botões nas três abas, sem duplicação na listagem.
- [ ] Selecionar origens com e sem filtros, conferir as quatro setas e verificar escopo/ordem na revisão; limpar a seleção e conferir que somente a seta de Fetch permanece, com a atualização local.
- [ ] Reabrir a revisão pelo cabeçalho, preservando resultados; conferir que atualização local não faz Fetch.
- [ ] Revisar um lote com origem sem alterações/com erro e outra pronta; conferir diagnósticos preservados e execução só da pronta. Com todas inválidas, conferir ausência de submissão.

### Visualizações e identificação dos lotes

O histórico oferece **Unificado**, **Paralelo** e **Agrupado**, com a escolha preservada por workspace neste navegador. Unificado ordena os registros carregados por data e permite expandir um lote para inspecionar o SHA de cada repositório. Paralelo usa trilhas e cores por repositório e destaca os membros de um lote na mesma linha temporal. Agrupado separa os commits em seções recolhíveis por repositório. A legenda, os filtros e a seleção dos detalhes mantêm a origem do commit; arestas do grafo ligam somente pais reais do mesmo repositório. Um agrupamento visual não cria ancestralidade Git entre repositórios.

Na visualização Unificado, lotes usam um ícone de camadas empilhadas em laranja dentro de um círculo lilás. Ao expandir, conexões lilás com curvas ligam o símbolo aos membros, terminando em pontos na cor de cada repositório. Essas conexões representam o agrupamento, sem indicar ancestralidade Git.

**Commit em lote** indica proveniência confirmada pelo GitCosmos. O ID da execução é persistido como `BatchCommitId`, junto com o SHA de cada commit confirmado, em `batch_commit_members`. Essa relação permanece após a retenção do histórico de operações e pode aparecer nos diferentes workspaces aos quais o repositório pertença. Falhas/cancelamentos sem SHA confirmado não entram no lote. A migration recupera também os commits confirmados que ainda constarem no histórico de operações anterior a esse índice.

**Lote inferido** indica uma heurística local, sem alteração dos commits. Por padrão, exige **o mesmo autor**, repositórios diferentes, intervalo máximo de **5 minutos** entre quaisquer dois membros e pelo menos **80% de similaridade** das mensagens completas. O autor é identificado pelo e-mail de autoria (`%ae` do Git), desconsiderando caixa e espaços nas extremidades. Nomes iguais com e-mails diferentes não bastam; e-mails vazios não permitem inferir identidade. Variações no nome de exibição com o mesmo e-mail são aceitas. O cálculo das mensagens normaliza caixa e espaços e utiliza Dice sobre trigramas de caracteres, considerando repetições. A regra é aplicada a todos os pares; A parecido com B e B parecido com C não implica agrupar A com C. Não entram mensagens vazias nem dois commits do mesmo repositório no mesmo lote inferido. Mesmo com correspondência em 0%, o autor precisa ser o mesmo. Lotes com proveniência confirmada têm prioridade sobre a inferência e continuam associados pelo `BatchCommitId` explícito.

A versão da política de inferência foi atualizada para reavaliar também os lotes anteriormente salvos sem a condição de autoria. Isso utiliza os metadados já indexados na próxima atualização/inicialização, sem exigir nova varredura dos commits antigos no Git.

Em **Configurações → Identificação de commits em lote**, os sliders permitem definir **0–60 minutos** e **0–100%**. Zero minutos exige o mesmo segundo da data de autoria; zero por cento dispensa semelhança textual entre mensagens não vazias. Os valores ficam na base local, valem para todos os workspaces e invalidam a política dos agrupamentos inferidos no próximo acesso/atualização. O `BatchCommitId` confirmado não depende desses limites.

O índice persistido usa `workspace_history_commits` (workspace, repositório, SHA, data, metadados e associação) e `workspace_history_checkpoints` (referências já indexadas, último SHA lido e assinatura da composição/política). A primeira indexação inclui commits históricos anteriores ao cadastro. Atualizações com referências idênticas não percorrem o log. Quando surgem referências novas, `git log` exclui a ancestralidade já indexada e compara somente novos commits com seus vizinhos temporais. O índice temporal limita a busca de candidatos. Alterar a composição do workspace ou os sliders reavalia os agrupamentos com os metadados já persistidos. Rebase/reset/remoção de referências que retirem ancestralidade reconstroem o índice do repositório afetado. Cursors e associações são gravados atomicamente; uma leitura falha não avança o checkpoint.

Ao iniciar a API, uma tarefa em segundo plano verifica uma vez os workspaces existentes, sem timer, Fetch ou mutação Git. O histórico também atualiza o índice após suas leituras explícitas/notificações de mudanças. A resposta da API contém apenas lotes relacionados aos commits carregados, incluindo seus membros completos para evitar lotes cortados nas bordas das páginas. Arquivos/carregamentos do histórico continuam usando as APIs existentes; o contador de commits e a paginação visual referem-se ao conteúdo carregado. A primeira indexação de um histórico grande pode demorar mais; as seguintes reutilizam o índice.

Os cenários funcionais desta ampliação foram executados nos dois repositórios autorizados; as limitações estão registradas abaixo.

Ao abrir um workspace, a aba inicial é **Histórico**. Ela lista os commits carregados de seus repositórios, ordenados pela data de autoria, com nome do repositório, mensagem, SHA, autor e data. O mesmo SHA em dois repositórios continua sendo duas entradas. Não existe grafo com relações entre repositórios independentes.

O filtro de repositório restringe as origens consultadas. Referência e busca são enviadas às APIs de histórico existentes. Cada repositório mantém página, snapshot e erros próprios; **Carregar mais** consulta a página seguinte das origens que ainda têm conteúdo. A ordenação considera os commits carregados, não promete uma ordenação global de commits ainda não consultados. As leituras iniciais usam até três consultas simultâneas. Uma origem indisponível não apaga os dados conhecidos das demais.

Clicar em um commit abre abaixo os detalhes existentes de **Commit**, **Changes** e **File Tree**, sem desenhar outro histórico. Botão direito, tecla de menu ou Shift+F10 abrem as ações do commit com o contexto daquele repositório e workspace.

Em **Alterações locais**, os arquivos ficam agrupados por repositório, com Staged/Unstaged e indicação de conflitos. Clicar em um arquivo usa o diff e staging existentes. Stage/Unstage por seleção, bloco ou linha, menus de arquivo e confirmação de descarte mantêm o comportamento individual. A área direita também mantém o formulário de commit e a recuperação de Merge/Rebase do repositório selecionado.

Atualizações locais usam as versões já notificadas pelo Explorer. Respostas idênticas mantêm as estruturas e a seleção. Atualizações são adiadas durante edição ou menu aberto; não há novo temporizador de recarga nem Fetch automático nesta tela.

A aba **Repositórios** conserva a visão de cards/lista, seleção e ordenação anteriores. A ordem salva nela também é usada pelos novos lotes.

## Configurar, revisar e executar

1. Escolha uma operação em **Operações do workspace**.
2. Use **Todos** (padrão) ou **Selecionados**. A seleção é compartilhada com a listagem de repositórios e pode ser alterada no próprio formulário.
3. Informe valores compartilhados quando aplicáveis. Expanda um repositório para substituir mensagem, referência ou opções somente nele. Trocar o tipo de operação limpa as substituições individuais desse formulário.
4. Clique em **Revisar lote**. Cada repositório é consultado sem executar a mutação. A revisão mostra destino, erros, conflitos previstos e os comandos efetivamente fornecidos pelo plano. No salvamento de Stash, mostra os caminhos selecionados, pois esse plano fornece arquivos, não uma prévia de comando.
5. Confira as entradas prontas e inválidas. **Executar lote** envia somente as prontas, em uma única submissão com ID. **Descartar revisão** cancela a revisão e permite configurar outra.
6. Acompanhe progresso, resultado e diagnósticos em **Operações** na própria tela ou no painel global. Fechar o formulário, mudar de página ou recarregar não repete operações.

Os lotes novos executam sequencialmente, seguindo a ordem do workspace. Compartilham a fila, os limites e a política de recuperação da Milestone 7. Parar aguarda os comandos em andamento e pausa pendentes. Continuar um lote retoma somente itens ainda não executados; não confundir com **Continuar** uma operação Git individual em conflito.

## Comportamento por operação

| Operação | Configuração | Resultado e limites |
|---|---|---|
| Commit | Mensagem compartilhada ou individual; primeira linha é assunto, demais são descrição | Usa somente o Stage existente, sem Stage automático, Amend ou Push. Resultado confirmado conserva o SHA no histórico; repositório sem Stage é inválido na revisão. |
| Salvar Stash | Mensagem compartilhada ou individual | Guarda os arquivos alterados daquele repositório, incluindo staged, unstaged e novos arquivos conforme o fluxo existente. Repositórios limpos não geram Stash vazio. |
| Aplicar Stash | Expandir cada repositório e escolher sua entrada específica; remover após sucesso é opcional | A escolha usa o SHA da entrada. Não aplica implicitamente o primeiro Stash. Restauração do índice e remoção somente após sucesso seguem as proteções existentes. |
| Merge | Origem compartilhada ou individual, estratégia individual | Destino é o branch atual, exibido na revisão. Para mudar destino, execute Checkout antes. Estratégias: padrão, sem fast-forward, somente fast-forward e squash. Conflito previsto é aviso; conflito real usa diagnóstico Git e resolvedor existente. |
| Rebase | Base compartilhada ou individual | Rebase normal do branch atual sobre a base. Revisão avisa sobre histórico publicado quando detectado. Conflitos usam resolução, Continuar/Abortar individuais; nenhum force push automático. |
| Criar Tags | Nome, mensagem e referência compartilhados ou individuais; remoto por repositório | Tags anotadas. Referência pode ser branch ou SHA completo. Publicação fica desmarcada; só ocorre nos repositórios em que for solicitada. Falha de publicação pode deixar a Tag local criada; conferir estado antes de outra tentativa. |

Cada execução resolve o perfil do workspace novamente e revalida tokens sob os locks existentes. Uma alteração externa após a revisão pode invalidar o item. A revisão não reserva os arquivos até a execução.

## Falhas e recuperação

- Erro de revisão em uma origem: corrigir a configuração, descartar a revisão e revisar novamente. Nenhuma mutação é executada durante a revisão.
- Falha conhecida durante a execução: itens anteriores permanecem concluídos e os pendentes são pausados. Corrigir o problema; uma nova tentativa do item com falha exige nova revisão.
- Conflito de Merge/Rebase: abrir **Alterações locais**, selecionar o repositório/arquivo, resolver e usar **Continuar** ou **Abortar** no fluxo individual. Depois decidir sobre os pendentes do lote.
- Cancelamento ou resultado desconhecido: conferir arquivos, índice e histórico reais. Cancelar não desfaz operações anteriores.
- Perda da resposta de submissão: o formulário conserva o ID e consulta o acompanhamento; não envia o lote automaticamente outra vez. Consultar o painel de operações e o estado local antes de iniciar outra operação. Quando o servidor rejeita explicitamente a submissão antes da aceitação, a revisão é descartada e uma nova revisão fica disponível, sem reenvio automático.
- Reinício da API: execuções incompletas são recuperadas como interrompidas, sem replay. Diagnósticos Git são transitórios e não sobrevivem ao reinício; estados, códigos, horários e SHAs de commits confirmados permanecem no histórico.

## Resultado da validação no Chrome headless — 09/12/2026

A automação usou uma instância exclusiva do Google Chrome, sem assumir mouse, teclado ou as janelas do usuário. Alterações de arquivos, commits, branches, Stashes e Tags ocorreram somente em GitCosmosTest1/GitCosmosTest2. Não houve envio a remotos externos. Publicação e rejeição foram testadas em um remoto bare dentro de GitCosmosTest1, com hook que rejeita somente as tags de cenário.

### Cenários aprovados

| Área | Evidência funcional |
|---|---|
| Histórico | Unificado, Paralelo e Agrupado; detalhes Commit/Changes/File Tree; filtros de repositório, referência e mensagem; paginação; menus por botão direito e Shift+F10. Diff medido com largura útil, sem o colapso anterior. |
| Identificação de lotes | Commit em lote nativo com dois SHAs, mensagens individuais e BatchCommitId persistido; inferência por mensagens semelhantes, mesmo autor e até 5 minutos; rejeição por autores diferentes e janela excedida; extremos 0/60 minutos e 0/100%; critérios restaurados a 5 minutos/80%. |
| Índice | Consultas repetidas estáveis; remoção/reinclusão do vínculo do segundo repositório reavalia os lotes e recupera commits históricos; reescrita de referência remove a identidade antiga repositório/SHA. Um SHA ainda alcançável em outra origem continua legítimo nessa outra origem. |
| Configuração e nomes | Apelidos temporários pelo card e pelo menu do sidebar refletidos em histórico, lote, alterações e operações; nome do workspace atualizado sem F5 e restaurado; três seletores de perfil por contexto PrimeVue, com limpeza do alvo ao trocar o tipo. |
| Alterações locais | Dois painéis inicialmente recolhidos, rascunhos e seleções independentes, preservação ao recolher/expandir; Stage/Unstage com Ctrl/Shift; Stage por bloco e por uma única linha sem preparar a linha vizinha; descarte somente do arquivo descartável selecionado. |
| Atualização | Menu de arquivo e instância do diff preservados durante edição externa; observação em repouso sem novas chamadas de histórico/índice. Uma origem indisponível simulada somente no navegador mantém a outra legível. |
| Dimensões | Redimensionamento por arraste/teclado dos arquivos/diff; alturas do histórico, detalhes e painéis; árvore/diff, Staged/Unstaged e diff/commit; larguras independentes das trilhas paralelas com Home/End e persistência após recarga. |
| Commit | Mensagem/descrição compartilhadas e individuais conferidas no Git; Stage consumido e alterações unstaged preservadas; origem sem Stage inválida não impede execução somente da origem pronta; descarte de revisão sem mutação. |
| Stash | Salvamento/aplicação com patches staged e unstaged comparados antes/depois; arquivos novos restaurados; escolha explícita da entrada; manter uma entrada e remover outra após sucesso; colisão real de arquivo não rastreado exibe saída Git e preserva arquivo local e entrada mesmo com remoção após sucesso marcada. |
| Merge | Padrão e sem fast-forward; aviso de conflito antes da execução; diagnóstico real e pausa do próximo item; editor de três painéis, contador, resolução e Continuar individuais; Abortar restaura o HEAD. |
| Rebase | Bases independentes, reescrita e conflitos reais; Abortar preserva o HEAD anterior; seleção de ambos os lados no editor e Continuar produzem o novo commit. O aviso de histórico publicado não foi exercitado nesta rodada. |
| Tags | Anotações com assunto/descrição e substituição individual; referências por branch e SHA completo; nenhuma publicação implícita; publicação em remoto local somente na origem selecionada; rejeição mantém a Tag local e o diagnóstico orienta não repetir a criação. |
| Proteções | Stage alterado após revisão invalida o token, sem novo commit; ordem manual e escopos Todos/Selecionados; perda da resposta após aceitação mantém o mesmo ID sem reenvio nem duplicação após F5; Parar/Continuar atua somente nos pendentes; Cancelar sinaliza resultado incerto do item em andamento e não inicia o próximo. |
| Temas e idiomas | pt-BR, es e en; Cosmic Dark/Light; largura reduzida; seletores, divisores e menus por teclado. Perfil efetivo do workspace conferido nas consultas e nas execuções. |

### Correções aplicadas e retestadas

- Filtros vazios no estado inicial: os Selects de branch e autor passam a exibir **Todas as branches** e **Todos os autores**. Build e conferência no Chrome aprovados; testes de regressão atualizados.
- Revisão durante descoberta de referências: os dois acessos a **Revisar lote** aguardam o término da leitura de branches/Stashes das origens do lote. Conferência com resposta deliberadamente retida e liberada no navegador mostrou bloqueio/desbloqueio correto. Tags por SHA completo repetidas com sucesso nas duas origens; teste unitário acrescentado.

Uma retomada inicial de Tags foi rejeitada por revisão inválida. Duas repetições controladas, incluindo retomada imediata e comparação do token original com nova leitura, concluíram sem repetição dos itens. Não foi reproduzida uma falha determinística da fila; permanece registrado para investigação se voltar a ocorrer.

### Estado restaurado e complementos

GitCosmosTest1 e GitCosmosTest2 voltaram a main e aos HEADs anteriores à validação. Todos os Stashes anteriores foram preservados. Os dois documentos originalmente não rastreados de GitCosmosTest2 foram restaurados e comparados ao conteúdo preservado, considerando a conversão LF/CRLF do Git. Branches codex/m75-*, Tags m75-* e novos Stashes de cenário permanecem para consulta; o alias de remoto temporário foi removido. Nome, critérios de inferência e vínculo do workspace foram restaurados. A instância headless pertence apenas a esta validação e é encerrada ao final; a API foi reiniciada de forma controlada para validar recuperação, mantendo a mesma base, e permanece em execução.

Os complementos de reinício, permissão/perfil alternativo, escala, nome duplicado e aviso de Rebase publicado foram executados na rodada adicional descrita abaixo. As suítes e a cobertura das correções posteriores foram aprovadas pelo usuário em 10/12/2026.

Evidências locais não versionadas: scripts, capturas e snapshots em artifacts/browser-validation, incluindo executions.json, queue-control-results.json, stop-recheck.json e restoration-results.json. Os arquivos estão na pasta já ignorada do projeto; não contêm credenciais Git.

## Complemento da validação: escala, recuperação e perfis

A pedido do usuário, foram gerados 101 repositórios descartáveis em C:\Repos\ReposTestes\GitCosmosM75Scale (M75Scale001 a M75Scale101), inicialmente com 16 commits cada. O workspace temporário **M75 Escala Local** foi usado somente nesta rodada. A automação usou uma instância própria do Chrome headless; não ocupou mouse/teclado nem controlou o Chrome pessoal.

| Verificação | Resultado |
|---|---|
| 30 repositórios | 480 commits; três modos, filtro de origem e painéis independentes aprovados. Carga observada de cerca de 79 s; trocas de modo entre 49 e 272 ms. |
| 101 repositórios | 1.616 commits; Unificado, Paralelo e Agrupado, filtro, rolagem horizontal e montagem preguiçosa dos painéis aprovados. Trocas observadas de 104, 784 e 1.156 ms, respectivamente; heap JavaScript aproximado de 101 MiB. |
| Reinício real da API | Lote pausado após a primeira Tag. Após reinício, mesmo ID marcado como interrompido, primeira Tag preservada e item pendente cancelado, sem execução nem repetição após F5. Critérios 5 minutos/80% preservados. |
| Permissão e alternativa | Servidor Git HTTP restrito a loopback retornou 403 para o perfil de workspace de teste. O diálogo permitiu escolher explicitamente outro perfil; novo Fetch funcionou. O vínculo permanente do workspace continuou prevalecendo sobre o perfil do repositório. Perfis temporários e vínculos foram removidos/restaurados em finally. Nenhuma conta real nem permissão externa foi alterada. |
| Repouso após a limpeza | Observação de 65 s: uma consulta periódica de status, nenhuma nova chamada de histórico/índice e nenhuma recarga desses painéis. |
| Nome e Rebase | Nome em branco bloqueado; nome duplicado recusado com 409 e mensagem localizada, preservando o nome original. Referência remota local confirmou o aviso de histórico publicado; descartar a revisão preservou o HEAD. |

Correções decorrentes desta rodada:

- Leituras periódicas com status idêntico não incrementam a versão de todas as origens nem provocam releituras de histórico/índice.
- Notificações próximas são agrupadas e passam pela leitura limitada a três origens; a indexação em andamento termina e recebe no máximo uma nova solicitação pendente, em vez de ser cancelada/reiniciada a cada notificação. Troca de contexto e desmontagem continuam cancelando leituras obsoletas.
- O índice lê o Git em grupos de até três repositórios, antes da transação. Consultas/gravações EF Core continuam serializadas no mesmo contexto; checkpoints e associações permanecem atômicos.
- Testes de regressão atualizados para notificações, fallback idêntico, troca de contexto e limite de concorrência. Builds frontend e solução .NET, incluindo compilação do projeto de testes, aprovados; suítes não executadas pelo agente.

Ao final, somente os cadastros dos 101 repositórios e o workspace criados para esta rodada foram removidos, após conferir caminhos e vínculos exclusivos. Nenhuma pasta foi apagada. Remoto HTTP e helper fictícios foram retirados da configuração do repositório descartável. GitCosmosTest1/2 foram conferidos novamente: mesmos HEADs, main e status anteriores. Os cenários permanecem no disco com fixture-manifest.json para eventual reimportação.

Evidências adicionais locais: scale-30-results.json, scale-101-results.json, scale-limit-results.json, auth-recovery-results.json, restart-results.json, remaining-results.json, idle-periodic-results.json e scale-cleanup-results.json em artifacts/browser-validation. Nenhuma credencial real foi usada no servidor descartável.

## Checklist manual

Usar somente repositórios de teste autorizados. Os itens marcados foram executados na rodada funcional abaixo. Itens amplos que incluem cenários adicionais ainda não exercitados continuam abertos; isso não invalida os subcenários já aprovados.

- [x] Renomear um repositório pelo sidebar e conferir, sem F5, histórico nos três modos, alterações locais, seleção/revisão de lote e operações já listadas. Repetir pelo card de configurações do repositório e conferir que a pasta local manteve o nome original.
- [x] Renomear o workspace pelo diálogo da engrenagem. Conferir título/sidebar/listagens atualizados e as mensagens de erro para nome inválido/duplicado. Na configuração de perfil por contexto, alternar Workspace/Repositório e conferir os três seletores PrimeVue e o destino correto ao aplicar o perfil.
- [x] Conferir Operações do Workspace e os painéis de alterações locais inicialmente recolhidos. Expandir dois repositórios, selecionar arquivos diferentes e editar rascunhos de commit diferentes. Recolher/expandir um deles e conferir que os dados do outro não mudaram.
- [x] Preencher mensagem/descrição compartilhadas e valores individuais; revisar e conferir o assunto/corpo de cada commit. Testar também a anotação de Tag. Conferir revisão, execução única e descarte de revisão, além dos campos adequados para Stash/Merge/Rebase/Aplicar Stash.
- [x] Arrastar os separadores do histórico, detalhes, árvore/diff, listas/diff, diff/commit e Staged/Unstaged em dois repositórios. Redimensionar somente uma trilha em Paralelo e conferir o alinhamento do grafo e a largura das outras. Recarregar e conferir as dimensões preservadas. Repetir com teclado Home/End.

- [x] Alternar entre Unificado, Paralelo e Agrupado. Selecionar um commit em cada visualização e conferir que Commit/Changes/File Tree continuam mostrando o mesmo repositório e SHA. Recarregar a página e conferir a preferência da visualização.
- [x] Criar um Commit em lote com dois repositórios preparados. Conferir um registro expansível em Unificado e a conexão entre trilhas em Paralelo. Expandir o lote e inspecionar cada SHA; em Agrupado conferir a identificação de lote nos commits individuais. Repetir com um item inválido/falhando e conferir que somente commits confirmados recebem a proveniência do lote.
- [x] Criar externamente commits do mesmo autor em repositórios diferentes com mensagens semelhantes e intervalo de até 5 minutos. Conferir a indicação Lote inferido; repetir com mensagens diferentes e horário fora do limite para conferir que não se agrupam. Repetir com e-mails de autoria diferentes, mesmo nome e mesma mensagem/horário: não devem ser agrupados, inclusive com o slider de correspondência em 0%. Conferir que dois commits do mesmo repositório nunca entram juntos no mesmo lote inferido.
- [x] Em Configurações, testar os dois sliders nos extremos e salvar. Voltar ao histórico e atualizar; conferir que somente os lotes inferidos foram reavaliados. Voltar aos padrões 5 minutos/80%. Reiniciar a API e conferir que os valores foram preservados.
- [x] Adicionar um repositório que já tenha commits antigos correlacionados com outro. Conferir o agrupamento desses commits anteriores ao cadastro. Remover esse repositório do workspace e conferir que a associação deixa de incluir essa origem, sem remover arquivos do computador.
- [x] Em branch de teste descartável, reescrever o histórico com rebase/reset e atualizar. Conferir a remoção dos SHAs antigos do índice de lotes e os novos SHAs na seleção dos detalhes.

- [x] Abrir o workspace e conferir Histórico como aba inicial. Alternar para Alterações locais e Repositórios; conferir cards/lista e as ações de lote disponíveis no cabeçalho.
- [x] Usar dois repositórios com commits diferentes e pelo menos um SHA em comum. Conferir a identificação de origem e duas entradas para o SHA compartilhado.
- [x] Filtrar por repositório, referência e mensagem/SHA. Carregar mais páginas e conferir que cada origem segue sua própria paginação. Deixar uma origem indisponível e conferir erro localizado, com as demais preservadas.
- [x] Abrir um commit de cada origem e conferir metadados, Changes, File Tree, diff e menu por botão direito e Shift+F10. As ações devem manter o workspace e repositório corretos.
- [x] Em Alterações locais, preparar arquivos com mudanças staged e unstaged, novos arquivos e conflito. Conferir agrupamento e abrir o diff de cada repositório.
- [x] Selecionar arquivos com Ctrl/Shift e usar Stage/Unstage. Repetir por bloco e linhas no diff. Testar descarte em arquivo descartável e confirmar que só os caminhos/linhas escolhidos foram alterados.
- [x] Manter arquivo selecionado, rolagem e menu aberto enquanto outro programa salva arquivos. Conferir que conteúdo idêntico não recria a lista/diff e que a atualização aguarda a conclusão da edição/menu.
- [x] Alterar a ordem em Repositórios, escolher Todos e revisar Commit. Conferir a mesma ordem; repetir com Selecionados e conferir somente a seleção, inclusive quando há filtros na listagem.
- [x] Fazer Commit em dois repositórios com Stage e alterações unstaged. Usar mensagem compartilhada e substituir uma individualmente. Conferir mensagens, SHAs no resultado e permanência das alterações unstaged.
- [x] Incluir um repositório sem Stage no Commit e outro pronto. Conferir erro apenas no primeiro e execução apenas das entradas prontas. Descartar outra revisão e conferir que nenhum commit foi criado.
- [x] Salvar Stash nomeado em duas origens, incluindo staged, unstaged e novo arquivo. Conferir remoção das alterações guardadas e as entradas em cada repositório.
- [x] Aplicar entradas diferentes selecionadas explicitamente por origem, mantendo uma e removendo outra após sucesso. Conferir índice restaurado e ausência de escolha automática do primeiro Stash.
- [x] Provocar conflito/falha ao aplicar Stash e conferir diagnóstico real e preservação da entrada. Verificar o estado local antes de nova tentativa.
- [x] Fazer Merge sem conflito e testar as estratégias necessárias. Conferir origem e branch atual de destino por repositório. Para outro destino, fazer Checkout antes de revisar.
- [x] Provocar conflito de Merge em uma origem. Conferir diagnóstico, preservação do sucesso anterior e pausa de pendentes; resolver e Continuar individualmente. Repetir em branch descartável usando Abortar.
- [x] Fazer Rebase sobre bases diferentes por origem. Conferir nova sequência de commits e aviso para histórico publicado. Provocar conflito, resolver e Continuar; repetir usando Abortar.
- [x] Criar Tags anotadas com referência/mensagem compartilhada e substituições individuais, incluindo SHA completo. Conferir que não houve publicação sem marcar a opção.
- [x] Solicitar publicação em remoto de teste em apenas uma origem. Provocar rejeição em outra tentativa e conferir a Tag local e o diagnóstico antes de tentar novamente.
- [x] Revisar uma operação, alterar HEAD/Stage em outro console e executar. Conferir rejeição do plano desatualizado e ausência de repetição automática.
- [x] Confirmar que o perfil efetivo do workspace prevalece sobre o do repositório, incluindo alternativa explícita escolhida após falha. Testar conta sem acesso somente em remoto de teste autorizado.
- [x] Acompanhar execução na tela e no painel global. Fechar a página/recarregar e conferir o mesmo ID, sem commits, Stashes ou Tags duplicados. Testar Parar/Continuar e Cancelar.
- [x] Conferir pt-BR, es e en; Cosmic Dark e Light; campos Select por teclado, nomes acessíveis, foco e largura reduzida. Conferir também a leitura progressiva em workspaces com múltiplas origens.
- [x] Suítes e cobertura mínima de 95% da implementação anterior aprovadas pelo usuário antes desta rodada funcional.
- [x] Executar as suítes backend/frontend e verificar coverage após as correções finais de interface, notificações e indexação desta rodada, sem reduzir limites ou exclusões. Aprovação da execução manual confirmada pelo usuário em 10/12/2026.

## Executar e validar

Interromper a instância atual da API pelo terminal em que ela foi iniciada antes de compilar a versão integrada, para liberar as DLLs.

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
dotnet run --project .\src\backend\GitCosmos.API
```

Abrir [GitCosmos local](http://127.0.0.1:5210/). Em outro terminal, quando desejar validar testes e cobertura:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Test.ps1
```

O valor de **Paralelismo** (de 1 até a quantidade de repositórios do workspace) aplica-se tanto à revisão inicial quanto à execução de Fetch, Pull, Push e Checkout em lote. A revisão mantém a ordem da lista mesmo quando as checagens terminam fora de ordem. Ao solicitar parada, as checagens já iniciadas terminam e nenhum novo repositório é iniciado.

O histórico aberto por **Operações do workspace**, pelo sidebar ou automaticamente na execução usa um único painel global inferior. O divisor superior aumenta a altura ao arrastar para cima; o botão junto ao X destaca a lista em dialog Cosmic Extended, sem duplicá-la. Nas rotas de workspace, o histórico usa o contexto dessa rota. Os indicadores Repositórios, Modificados, Atrás do remoto e À frente do remoto aparecem nas três abas.

A seleção de paralelismo se ajusta ao número de repositórios disponíveis e exibe aviso sobre a ordem de execução quando maior que 1. Com concorrência, a lista permanece ordenada, mas os comandos podem iniciar ou concluir fora dessa ordem.

O histórico possui o filtro PrimeVue **Branches em comum**. As opções são calculadas pelas branches locais reais (não pelas referências dos commits carregados), comparando nomes exatos, incluindo maiúsculas e minúsculas. O conjunto acompanha o filtro de repositório e mudanças de contexto/branches. Um único repositório exibe todas as suas branches; se qualquer origem não possui branches, só aparece **Todas as branches**. Falhas de leitura são exibidas com opção de tentar novamente, sem oferecer interseção parcial. O filtro consulta o histórico da branch em todas as origens e combina com a busca e o autor nos modos Unificado, Paralelo e Agrupado.
