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

- [ ] Abrir Estatísticas em GitCosmosTest1, conferir os totais em um intervalo conhecido e consultar um período sem commits.
- [ ] Conferir commits no primeiro/último dia do período e meses sem atividade. Comparar com o Git usando a data de committer em UTC.
- [ ] Filtrar por autor. Conferir nomes iguais com e-mails diferentes e diferenças de maiúsculas no mesmo e-mail.
- [ ] Abrir Estatísticas no workspace GitCosmos Tests; comparar a seleção individual com Todos os repositórios. Se houver SHAs compartilhados, conferir a deduplicação no total e as contagens individuais preservadas.
- [ ] Consultar um branch/tag e comparar o SHA apresentado. Informar uma referência ausente; conferir o erro individual no workspace e a identificação do resultado parcial.
- [ ] No treemap, conferir pasta, arquivo vazio, arquivo binário e bytes; entrar e subir pastas e informar um caminho relativo manualmente.
- [ ] Selecionar arquivo, consultar histórico e autoria; conferir que as consultas usam o SHA mostrado no treemap.
- [ ] Filtrar os itens de uma pasta; usar paginação com mais de 50 itens e conferir o aviso quando houver mais de 200 blocos.
- [ ] Cancelar consulta em andamento e trocar repositório, referência ou idioma. Conferir que respostas antigas não aparecem no novo contexto.
- [ ] Conferir Cosmic Dark/Light, pt-BR/es/en, Tab/Enter nos blocos e ações equivalentes na tabela.
- [ ] Conferir árvores grandes e muitos colaboradores: paginação, limites informados e ausência de conteúdo de arquivos carregado sem solicitação.
- [ ] Executar as suítes unitárias e confirmar a cobertura mínima de 95%.

Builds validam a compilação; testes automatizados, desempenho em repositórios reais e aceite pela interface aguardam execução manual. Não considerar a Milestone 10 validada antes dessas verificações.
