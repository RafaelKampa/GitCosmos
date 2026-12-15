# Milestone 10 — Estatísticas e exploração visual

O link **Estatísticas e exploração**, no topo das páginas de repositório e workspace, abre uma consulta somente de leitura. As páginas existentes de histórico, alterações locais e File Tree permanecem disponíveis.

## Estatísticas

Escolha o repositório (ou todos os repositórios do workspace), a referência Git, o período e, opcionalmente, um autor. A referência inicial é `HEAD`; pode ser um branch, uma tag ou um SHA de commit. Não há fetch automático nem mudança de branch. O período inicial cobre o mês atual e os onze anteriores.

- A data usada é a de criação do commit (**committer date**), normalizada para UTC. Os dias inicial e final são inclusivos. Isso é diferente da data de autoria apresentada no histórico de arquivos.
- São contados commits alcançáveis pela referência selecionada, incluindo merges. Alterações locais e stashes não entram na consulta de `HEAD`/branches normais. Uma referência explícita de stash, se fornecida, continua sendo uma revisão Git e segue sua ancestralidade.
- Cada SHA conta uma vez no total agregado do workspace. O mesmo commit em dois repositórios mantém uma ocorrência na contagem de cada repositório, mas somente uma no total. O indicador de ocorrências compartilhadas mostra a diferença entre a soma por repositório e o total deduplicado.
- Colaboradores são agrupados pelo e-mail de autoria, ignorando espaços nas extremidades e diferenças de maiúsculas. E-mails diferentes permanecem separados, mesmo com nomes iguais. Quando o commit não tem e-mail, usa-se o nome normalizado com um identificador separado.
- A participação corresponde à quantidade de commits do colaborador dividida pelo total de commits únicos após os filtros. Ela não representa produtividade, esforço ou linhas escritas.
- Meses sem commits aparecem com zero. A tabela de colaboradores é paginada em grupos de 50.
- A revisão consultada é resolvida para um SHA antes da leitura. O resultado informa esse SHA para cada repositório, permitindo identificar a origem da consulta.
- Se um repositório falhar, ele recebe uma mensagem própria e não contribui para os totais. O resultado dos demais permanece disponível, mas deve ser interpretado como parcial até corrigir a falha.

## Treemap

No workspace, selecione um repositório antes de abrir o treemap. Esse modo usa somente o repositório e a referência; datas e autor não filtram o tamanho dos arquivos.

Os blocos representam **bytes dos blobs armazenados pelo Git** na revisão selecionada. Isso inclui arquivos binários sem ler seus conteúdos. Para arquivos LFS, representa o ponteiro versionado, não o arquivo externo. Pastas somam os descendentes; arquivos vazios recebem uma área visual mínima. Links simbólicos contam os bytes do link, sem seguir o destino. Submódulos são identificados, mas seus repositórios não são percorridos.

Clique em uma pasta para entrar e use **Pasta anterior** para subir. Também é possível informar um caminho relativo diretamente, útil em árvores muito grandes. O filtro de itens pesquisa os nomes completos dos filhos da pasta atual. O mapa exibe até 200 blocos; a tabela paginada contém todos os itens da consulta e oferece as mesmas ações por teclado.

Selecionar um arquivo permite consultar seu histórico e a autoria das linhas usando os endpoints existentes de histórico e Git blame, sempre no SHA resolvido. A autoria é agrupada pelo nome retornado pelo blame e mostra a porcentagem de linhas daquele arquivo. Arquivos vazios ou binários podem não ter autoria textual. Histórico e autoria são carregados somente quando solicitados.

## Limites e comportamento

São permitidos períodos de até 3.660 dias. Cada repositório pode retornar até 100.000 commits ou entradas de árvore por consulta, com saída de metadados limitada a 16 milhões de caracteres. A agregação mantém até 200.000 SHAs únicos. Não são exibidos totais silenciosamente truncados: exceder o limite produz uma mensagem para reduzir o período, escolher outra referência ou uma pasta mais específica. Consultas de repositórios diferentes compartilham no máximo dois slots de leitura e respeitam o timeout do executor Git existente.

Cancelar ou trocar o contexto aborta a requisição; respostas atrasadas não substituem o contexto atual. Nenhuma dessas ações executa commit, checkout, fetch ou outra mutação Git. Erros permitem nova consulta explícita.

## Checklist de aceite manual

- [x] Abrir Estatísticas em GitCosmosTest1, conferir os totais em um intervalo conhecido e consultar um período sem commits.
- [x] Conferir commits no primeiro/último dia do período e meses sem atividade. Comparar com o Git usando a data de committer em UTC.
- [x] Filtrar por autor. Conferir nomes iguais com e-mails diferentes e diferenças de maiúsculas no mesmo e-mail.
- [x] Abrir Estatísticas no workspace GitCosmos Tests; comparar a seleção individual com Todos os repositórios. Se houver SHAs compartilhados, conferir a deduplicação no total e as contagens individuais preservadas.
- [x] Consultar um branch/tag e comparar o SHA apresentado. Informar uma referência ausente; conferir o erro individual no workspace e a identificação do resultado parcial.
- [x] No treemap, conferir pasta, arquivo vazio, arquivo binário e bytes; entrar e subir pastas e informar um caminho relativo manualmente.
- [x] Selecionar arquivo, consultar histórico e autoria; conferir que as consultas usam o SHA mostrado no treemap.
- [x] Filtrar os itens de uma pasta; usar paginação com mais de 50 itens e conferir o aviso quando houver mais de 200 blocos.
- [x] Cancelar consulta em andamento e trocar repositório, referência ou idioma. Conferir que respostas antigas não aparecem no novo contexto.
- [x] Conferir Cosmic Dark/Light, pt-BR/es/en, Tab/Enter nos blocos e ações equivalentes na tabela.
- [x] Conferir árvores grandes e muitos colaboradores: paginação, limites informados e ausência de conteúdo de arquivos carregado sem solicitação.
- [x] Executar as suítes unitárias e confirmar a cobertura mínima de 95% após as correções desta validação.

Validação funcional concluída em 15/12/2026 pelo Chrome, sem controle do mouse/teclado do computador, exclusivamente no workspace GitCosmos Tests e nos repositórios GitCosmosTest1 e GitCosmosTest2. O usuário confirmou a aprovação de todos os testes e o atendimento à cobertura mínima de 95% após as correções finais. Milestone 10 concluída, com todos os itens de aceite aprovados.

## Evidências da validação funcional — 15/12/2026

- Consulta inicial de `HEAD`: GitCosmosTest1 com 10 commits e 3 colaboradores; GitCosmosTest2 com 2 commits e 2 colaboradores. O workspace retornou 12 commits únicos e 4 colaboradores. Valores comparados com o histórico Git das origens autorizadas.
- Fixture `codex/m10-statistics-20261215`, criada somente nos dois repositórios de teste, com SHA `ec962744ad697a5d61d62f96ad0a1fb17200dcc0`: 67 commits em cada origem, 67 commits únicos e 67 ocorrências compartilhadas no workspace, 66 colaboradores. E-mails com diferenças de maiúsculas foram agrupados; o mesmo nome com outro e-mail permaneceu separado. Paginação de 50 colaboradores e filtro por autor conferidos.
- Limites UTC: commits em `2026-01-31T23:59:59Z` e `2026-02-01T00:00:00Z` apareceram somente em seus respectivos dias. Meses sem atividade e período vazio retornaram zero. Branch, tag existente e SHA completo produziram as revisões esperadas; referência ausente em uma origem preservou o resultado da outra.
- Treemap da fixture: 226 entradas e 2.807 bytes; arquivo vazio de 0 bytes, binário de 8 bytes, link simbólico de 12 bytes, ponteiro LFS de 132 bytes, pasta de 15 bytes e submódulo sem navegação interna. Navegação por bloco/tabela/Enter, retorno à pasta anterior, caminho manual, busca sem resultados e recuperação de caminho inválido conferidos. Histórico e autoria do arquivo `GitCosmosSamples/SCENARIOS.md` consultados no SHA exibido; o histórico identificou o commit `46a865ce8a5a20d9c419114a24e07c172da727ad`, e o blame atribuiu 25 linhas ao autor esperado. Binário recebeu o diagnóstico de autoria indisponível; arquivo vazio permaneceu sem linhas atribuídas.
- Volume: árvore com 10.001 arquivos manteve 200 blocos e 50 linhas por página, permitindo encontrar o último arquivo. Histórico de 30.000 commits retornou 30.000 commits e um colaborador. Árvores e históricos com 100.001 entradas/commits exibiram o limite de segurança, sem apresentar contagem truncada como completa.
- Cancelamento real do treemap e das estatísticas confirmado na interface e nos registros HTTP 499 (`request_cancelled`). A resposta cancelada não reapareceu; uma nova consulta explícita funcionou. Troca de repositório durante leitura não publicou o resultado antigo no novo contexto. pt-BR, es, en e Cosmic Dark/Light conferidos, inclusive diagnóstico localizado de referência ausente. Idioma e tema originais foram restaurados.

Correções encontradas e aplicadas: nomes acessíveis nos selects de repositório/autor, texto inicial **Todos os autores**, diagnóstico específico de referência ausente nos três idiomas e identificação correta do workspace no caminho de navegação da página de estatísticas. Regressões unitárias foram adicionadas; não foram executadas pelo agente. Build integrado com frontend e backend aprovado, sem erros ou avisos do .NET.

Os HEADs, branches ativas e arquivos locais originais dos dois repositórios foram preservados. A fixture pequena permanece disponível para reprodução; as quatro branches temporárias de grande volume foram removidas após a validação. Nenhuma operação foi enviada a remotos e nenhum repositório profissional foi alterado. A API recompilada permaneceu em execução.
