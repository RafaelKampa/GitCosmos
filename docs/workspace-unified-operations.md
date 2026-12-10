# Milestone 7.5 — Workspace unificado e operações em lote

Implementação entregue em 09/12/2026. Builds e inspeção estática não comprovam aprovação funcional nem cobertura. Os testes novos foram preparados para execução manual; nenhum teste ou operação Git em repositórios gerenciados foi executado pelo agente nesta implementação.

O usuário confirmou a aprovação de todos os testes após os ajustes iniciais. A cobertura ainda apontou lacunas em `workspace-activity.store.ts` e `WorkspaceBatchPanel.vue`. Foram acrescentados testes de idioma nas requisições reais interceptadas, cancelamento de paginação e descoberta, lote parcialmente válido, resposta de submissão incerta e apresentação dos avisos de Merge/Rebase e dos caminhos do Stash. A cobertura desses testes complementares aguarda execução manual; o mínimo de 95% e as exclusões permanecem inalterados.

## Navegação e leitura

### Nomes, configurações e painéis do workspace

O nome de exibição definido no sidebar é aplicado também ao histórico (inclusive membros de lotes já carregados), às alterações locais, aos formulários/revisões de lote e ao acompanhamento das operações. Alterar o apelido atualiza a apresentação sem reler commits nem modificar o nome físico da pasta ou o registro de execução. O apelido do repositório continua salvo nas preferências deste navegador, como no sidebar. A engrenagem do repositório oferece um card para renomeá-lo; a engrenagem do workspace oferece o equivalente, atualizando seu cadastro pelo serviço existente. O título do workspace acompanha o nome atualizado no Explorer.

Os três seletores de **Configurar perfil por contexto** usam PrimeVue: tipo de contexto, contexto específico e política/perfil. Trocar o tipo limpa o contexto selecionado e mantém as regras de precedência existentes.

**Operações do Workspace** inicia recolhido. Operação e Escopo ocupam a primeira linha. O editor compartilhado apresenta mensagem, descrição para Commit/Tag e botão com seta para a ação selecionada. O botão de ação executa o lote já revisado; **Revisar lote**, abaixo dos repositórios, prepara a revisão. A seta permite revisar ou descartar a revisão conforme o estado. Cada repositório tem seus campos individuais, incluindo descrição. Commit envia assunto e corpo separados; Tag combina mensagem e descrição como anotação. Stash mantém seu campo de mensagem; Merge/Rebase/Aplicar Stash apresentam os campos pertinentes à operação.

Em **Alterações locais**, cada repositório inicia recolhido. Expandir abre sua lista Staged/Unstaged ao lado de seu próprio diff e formulário de commit. É possível manter vários repositórios abertos, com seleções e rascunhos independentes; recolher e expandir o mesmo painel preserva sua instância nessa tela. Os menus, staging por bloco/linha e resolução de conflitos continuam usando os componentes individuais do repositório.

Os separadores permitem redimensionar: altura do histórico, altura do detalhe do commit, largura entre árvore e diff, largura/altura do painel de alterações de cada repositório, proporção entre diff e formulário e proporção Staged/Unstaged. No modo Paralelo, o separador à direita do cabeçalho de cada trilha altera sua largura e realinha os nós e arestas. As dimensões são preservadas no navegador por workspace/repositório, sem afetar os outros painéis. Os separadores também aceitam setas do teclado e Home/End.

Os ajustes acima têm build e verificação estática; testes e validação visual aguardam execução manual. A complementação de coverage de `WorkspaceHistorySettings.vue` verifica requisições substituídas: a conclusão de uma leitura/gravação antiga não pode encerrar o carregamento nem alterar o resultado da requisição atual.

### Visualizações e identificação dos lotes

O histórico oferece **Unificado**, **Paralelo** e **Agrupado**, com a escolha preservada por workspace neste navegador. Unificado ordena os registros carregados por data e permite expandir um lote para inspecionar o SHA de cada repositório. Paralelo usa trilhas e cores por repositório e destaca os membros de um lote na mesma linha temporal. Agrupado separa os commits em seções recolhíveis por repositório. A legenda, os filtros e a seleção dos detalhes mantêm a origem do commit; arestas do grafo ligam somente pais reais do mesmo repositório. Um agrupamento visual não cria ancestralidade Git entre repositórios.

**Commit em lote** indica proveniência confirmada pelo GitCosmos. O ID da execução é persistido como `BatchCommitId`, junto com o SHA de cada commit confirmado, em `batch_commit_members`. Essa relação permanece após a retenção do histórico de operações e pode aparecer nos diferentes workspaces aos quais o repositório pertença. Falhas/cancelamentos sem SHA confirmado não entram no lote. A migration recupera também os commits confirmados que ainda constarem no histórico de operações anterior a esse índice.

**Lote inferido** indica uma heurística local, sem alteração dos commits. Por padrão, exige **o mesmo autor**, repositórios diferentes, intervalo máximo de **5 minutos** entre quaisquer dois membros e pelo menos **80% de similaridade** das mensagens completas. O autor é identificado pelo e-mail de autoria (`%ae` do Git), desconsiderando caixa e espaços nas extremidades. Nomes iguais com e-mails diferentes não bastam; e-mails vazios não permitem inferir identidade. Variações no nome de exibição com o mesmo e-mail são aceitas. O cálculo das mensagens normaliza caixa e espaços e utiliza Dice sobre trigramas de caracteres, considerando repetições. A regra é aplicada a todos os pares; A parecido com B e B parecido com C não implica agrupar A com C. Não entram mensagens vazias nem dois commits do mesmo repositório no mesmo lote inferido. Mesmo com correspondência em 0%, o autor precisa ser o mesmo. Lotes com proveniência confirmada têm prioridade sobre a inferência e continuam associados pelo `BatchCommitId` explícito.

A versão da política de inferência foi atualizada para reavaliar também os lotes anteriormente salvos sem a condição de autoria. Isso utiliza os metadados já indexados na próxima atualização/inicialização, sem exigir nova varredura dos commits antigos no Git.

Em **Configurações → Identificação de commits em lote**, os sliders permitem definir **0–60 minutos** e **0–100%**. Zero minutos exige o mesmo segundo da data de autoria; zero por cento dispensa semelhança textual entre mensagens não vazias. Os valores ficam na base local, valem para todos os workspaces e invalidam a política dos agrupamentos inferidos no próximo acesso/atualização. O `BatchCommitId` confirmado não depende desses limites.

O índice persistido usa `workspace_history_commits` (workspace, repositório, SHA, data, metadados e associação) e `workspace_history_checkpoints` (referências já indexadas, último SHA lido e assinatura da composição/política). A primeira indexação inclui commits históricos anteriores ao cadastro. Atualizações com referências idênticas não percorrem o log. Quando surgem referências novas, `git log` exclui a ancestralidade já indexada e compara somente novos commits com seus vizinhos temporais. O índice temporal limita a busca de candidatos. Alterar a composição do workspace ou os sliders reavalia os agrupamentos com os metadados já persistidos. Rebase/reset/remoção de referências que retirem ancestralidade reconstroem o índice do repositório afetado. Cursors e associações são gravados atomicamente; uma leitura falha não avança o checkpoint.

Ao iniciar a API, uma tarefa em segundo plano verifica uma vez os workspaces existentes, sem timer, Fetch ou mutação Git. O histórico também atualiza o índice após suas leituras explícitas/notificações de mudanças. A resposta da API contém apenas lotes relacionados aos commits carregados, incluindo seus membros completos para evitar lotes cortados nas bordas das páginas. Arquivos/carregamentos do histórico continuam usando as APIs existentes; o contador de commits e a paginação visual referem-se ao conteúdo carregado. A primeira indexação de um histórico grande pode demorar mais; as seguintes reutilizam o índice.

Validação desta ampliação permanece pendente dos testes manuais. Nenhuma operação Git nem teste foi executado pelo agente nos repositórios gerenciados.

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

Os lotes novos executam sequencialmente, com até 100 repositórios e a ordem do workspace. Compartilham a fila, os limites e a política de recuperação da Milestone 7. Parar aguarda os comandos em andamento e pausa pendentes. Continuar um lote retoma somente itens ainda não executados; não confundir com **Continuar** uma operação Git individual em conflito.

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

## Checklist manual

Usar somente repositórios de teste autorizados. Os itens abaixo permanecem pendentes até sua confirmação.

- [ ] Renomear um repositório pelo sidebar e conferir, sem F5, histórico nos três modos, alterações locais, seleção/revisão de lote e operações já listadas. Repetir pelo card de configurações do repositório e conferir que a pasta local manteve o nome original.
- [ ] Renomear o workspace pelo diálogo da engrenagem. Conferir título/sidebar/listagens atualizados e as mensagens de erro para nome inválido/duplicado. Na configuração de perfil por contexto, alternar Workspace/Repositório e conferir os três seletores PrimeVue e o destino correto ao aplicar o perfil.
- [ ] Conferir Operações do Workspace e os painéis de alterações locais inicialmente recolhidos. Expandir dois repositórios, selecionar arquivos diferentes e editar rascunhos de commit diferentes. Recolher/expandir um deles e conferir que os dados do outro não mudaram.
- [ ] Preencher mensagem/descrição compartilhadas e valores individuais; revisar e conferir o assunto/corpo de cada commit. Testar também a anotação de Tag. Conferir botão com seta e descarte de revisão, além dos campos adequados para Stash/Merge/Rebase/Aplicar Stash.
- [ ] Arrastar os separadores do histórico, detalhes, árvore/diff, listas/diff, diff/commit e Staged/Unstaged em dois repositórios. Redimensionar somente uma trilha em Paralelo e conferir o alinhamento do grafo e a largura das outras. Recarregar e conferir as dimensões preservadas. Repetir com teclado Home/End.

- [ ] Alternar entre Unificado, Paralelo e Agrupado. Selecionar um commit em cada visualização e conferir que Commit/Changes/File Tree continuam mostrando o mesmo repositório e SHA. Recarregar a página e conferir a preferência da visualização.
- [ ] Criar um Commit em lote com dois repositórios preparados. Conferir um registro expansível em Unificado e a conexão entre trilhas em Paralelo. Expandir o lote e inspecionar cada SHA; em Agrupado conferir a identificação de lote nos commits individuais. Repetir com um item inválido/falhando e conferir que somente commits confirmados recebem a proveniência do lote.
- [ ] Criar externamente commits do mesmo autor em repositórios diferentes com mensagens semelhantes e intervalo de até 5 minutos. Conferir a indicação Lote inferido; repetir com mensagens diferentes e horário fora do limite para conferir que não se agrupam. Repetir com e-mails de autoria diferentes, mesmo nome e mesma mensagem/horário: não devem ser agrupados, inclusive com o slider de correspondência em 0%. Conferir que dois commits do mesmo repositório nunca entram juntos no mesmo lote inferido.
- [ ] Em Configurações, testar os dois sliders nos extremos e salvar. Voltar ao histórico e atualizar; conferir que somente os lotes inferidos foram reavaliados. Voltar aos padrões 5 minutos/80%. Reiniciar a API e conferir que os valores foram preservados.
- [ ] Adicionar um repositório que já tenha commits antigos correlacionados com outro. Conferir o agrupamento desses commits anteriores ao cadastro. Remover esse repositório do workspace e conferir que a associação deixa de incluir essa origem, sem remover arquivos do computador.
- [ ] Em branch de teste descartável, reescrever o histórico com rebase/reset e atualizar. Conferir a remoção dos SHAs antigos do índice de lotes e os novos SHAs na seleção dos detalhes.

- [ ] Abrir o workspace e conferir Histórico como aba inicial. Alternar para Alterações locais e Repositórios; conferir cards/lista e o botão Fetch All existente.
- [ ] Usar dois repositórios com commits diferentes e pelo menos um SHA em comum. Conferir a identificação de origem e duas entradas para o SHA compartilhado.
- [ ] Filtrar por repositório, referência e mensagem/SHA. Carregar mais páginas e conferir que cada origem segue sua própria paginação. Deixar uma origem indisponível e conferir erro localizado, com as demais preservadas.
- [ ] Abrir um commit de cada origem e conferir metadados, Changes, File Tree, diff e menu por botão direito e Shift+F10. As ações devem manter o workspace e repositório corretos.
- [ ] Em Alterações locais, preparar arquivos com mudanças staged e unstaged, novos arquivos e conflito. Conferir agrupamento e abrir o diff de cada repositório.
- [ ] Selecionar arquivos com Ctrl/Shift e usar Stage/Unstage. Repetir por bloco e linhas no diff. Testar descarte em arquivo descartável e confirmar que só os caminhos/linhas escolhidos foram alterados.
- [ ] Manter arquivo selecionado, rolagem e menu aberto enquanto outro programa salva arquivos. Conferir que conteúdo idêntico não recria a lista/diff e que a atualização aguarda a conclusão da edição/menu.
- [ ] Alterar a ordem em Repositórios, escolher Todos e revisar Commit. Conferir a mesma ordem; repetir com Selecionados e conferir somente a seleção, inclusive quando há filtros na listagem.
- [ ] Fazer Commit em dois repositórios com Stage e alterações unstaged. Usar mensagem compartilhada e substituir uma individualmente. Conferir mensagens, SHAs no resultado e permanência das alterações unstaged.
- [ ] Incluir um repositório sem Stage no Commit e outro pronto. Conferir erro apenas no primeiro e execução apenas das entradas prontas. Descartar outra revisão e conferir que nenhum commit foi criado.
- [ ] Salvar Stash nomeado em duas origens, incluindo staged, unstaged e novo arquivo. Conferir remoção das alterações guardadas e as entradas em cada repositório.
- [ ] Aplicar entradas diferentes selecionadas explicitamente por origem, mantendo uma e removendo outra após sucesso. Conferir índice restaurado e ausência de escolha automática do primeiro Stash.
- [ ] Provocar conflito/falha ao aplicar Stash e conferir diagnóstico real e preservação da entrada. Verificar o estado local antes de nova tentativa.
- [ ] Fazer Merge sem conflito e testar as estratégias necessárias. Conferir origem e branch atual de destino por repositório. Para outro destino, fazer Checkout antes de revisar.
- [ ] Provocar conflito de Merge em uma origem. Conferir diagnóstico, preservação do sucesso anterior e pausa de pendentes; resolver e Continuar individualmente. Repetir em branch descartável usando Abortar.
- [ ] Fazer Rebase sobre bases diferentes por origem. Conferir nova sequência de commits e aviso para histórico publicado. Provocar conflito, resolver e Continuar; repetir usando Abortar.
- [ ] Criar Tags anotadas com referência/mensagem compartilhada e substituições individuais, incluindo SHA completo. Conferir que não houve publicação sem marcar a opção.
- [ ] Solicitar publicação em remoto de teste em apenas uma origem. Provocar rejeição em outra tentativa e conferir a Tag local e o diagnóstico antes de tentar novamente.
- [ ] Revisar uma operação, alterar HEAD/Stage em outro console e executar. Conferir rejeição do plano desatualizado e ausência de repetição automática.
- [ ] Confirmar que o perfil efetivo do workspace prevalece sobre o do repositório, incluindo alternativa explícita escolhida após falha. Testar conta sem acesso somente em remoto de teste autorizado.
- [ ] Acompanhar execução na tela e no painel global. Fechar a página/recarregar e conferir o mesmo ID, sem commits, Stashes ou Tags duplicados. Testar Parar/Continuar e Cancelar.
- [ ] Conferir pt-BR, es e en; Cosmic Dark e Light; campos Select por teclado, nomes acessíveis, foco e largura reduzida. Em workspace grande, conferir leitura progressiva e erro do limite de 100 itens antes da revisão.
- [ ] Executar suítes e confirmar cobertura mínima de 95% no backend e frontend, sem reduzir limites ou exclusões.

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
