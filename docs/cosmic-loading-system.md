# Cosmic Loading System

Padrão de feedback de processamento do GitCosmos. Toda nova funcionalidade assíncrona deve indicar imediatamente que a ação foi recebida e manter o indicador até o término da execução e das atualizações necessárias da interface. Não usar duração mínima, porcentagens fictícias ou repetição automática de comandos.

## Componentes

Os componentes ficam em `src/frontend/src/shared/components/cosmic-loading`.

| Componente | Uso |
| --- | --- |
| `CosmicProgressSpinner` | SVG Triple Planet ou Cosmic Ring CSS; sem dependências adicionais |
| `CosmicButton` | PrimeVue Button com Ring no slot `loadingicon`, espaço reservado e `aria-busy` |
| `CosmicLoadingStatus` | Indicador e texto de status para conteúdo local ou de dialog |
| `CosmicLoadingOverlay` | Camada global fosca, foco e bloqueio real das superfícies subjacentes |
| `CosmicOperationStatus` | Aviso persistente e consulta de execuções cuja resposta foi perdida |
| `CosmicActionIcon` / `CosmicActionIndicator` | Ícone Cosmic existente, substituído pelo Ring durante o processamento e restaurado ao terminar |

Botões com ícone usam uma única área de 20px: em repouso mostram o SVG da ação; em processamento mostram somente o Ring. Em `CosmicButton`, informar `cosmic-icon="pull"`, `cosmic-icon="search"` etc. Em botões nativos, reutilizar `<CosmicActionIndicator :loading="busy" icon="commit" />`, com `on-primary` para fundo que exige branco. Não exibir ícone e spinner simultaneamente. O [Cosmic Button System](cosmic-button-system.md) integra os 47 SVGs brancos e os 25 novos coloridos fornecidos pelo usuário: primários preenchidos usam branco; controles neutros e cabeçalhos mantêm as artes coloridas. A lista anterior de 72 arquivos foi atendida. Para ações futuras sem arte disponível, não criar arte ou emprestar o símbolo de outra ação; solicitar o ícone ao usuário.

Triple Planet preserva `viewBox="0 0 100 100"`, órbita de raio 37/traço 1,5, planetas de raio 6 nos centros (50,13), (82.04,68.5) e (17.96,68.5), anel interno de raio 23/traço 2/dasharray 36 12.17. Planetas externos giram em 3s e o anel interno em 10s, ambos no sentido horário, linear e infinito. O degradê diagonal usa laranja 0%, azul 30%, violeta 65%/100%, com identificador único por instância. Não adicionar pulsação, sombras ou inverter a rotação.

Ring usa traço de 2px, segmentos azul/violeta/laranja e trilha neutra; gira em 0,9s no sentido horário. Em ação preenchida, `onPrimary` fornece arco branco sobre trilha branca translúcida. Todas as cores ficam em `shared/styles/tokens.css`; as cores de marca dos spinners são iguais nos dois temas. A trilha é #334155 no Dark e #CBD5E1 no Light.

| Tamanho | Dimensão | Aplicação usual |
| --- | --- | --- |
| xs | 14px | Ring por repositório |
| sm | 20px | Ring em ação/toolbar |
| md | 32px | Triple Planet em seção |
| lg | 48px | Triple Planet em dialog |
| xl | 72px | Triple Planet em página |
| xxl | 96px | Triple Planet na inicialização |

```vue
<CosmicProgressSpinner variant="planet" size="lg" />
<CosmicProgressSpinner variant="ring" size="sm" on-primary />
<CosmicButton :loading="saving" :disabled="incompatibleAction" label="…" @click="save" />
<CosmicLoadingStatus :active="loading" label="branchLoading" />
```

`label` do spinner é um texto acessível opcional. Dentro de um botão ou status já rotulado, deixar o spinner decorativo. Textos de status usam as chaves dos três catálogos pt-BR/es/en. `prefers-reduced-motion` remove as animações, preservando o indicador e o texto. Não manter animações montadas fora de uso.

## Escopos e ciclo de vida

`core/loading/loading.store.ts` mantém tokens independentes. Uma conclusão remove apenas o token que possui; não limpar um booleano global compartilhado. `useLoadingScope` integra o estado local existente e remove seu próprio token ao desmontar:

```ts
useLoadingScope(() => loading.value, {
  label: 'changesLoading',
  blocking: true,
});
useLoadingScope(() => saving.value || refreshing.value, {
  label: 'loadingOperation',
  repositoryId: () => props.repositoryId,
});
```

Usar overlay em inicialização, navegação e carga bloqueante de página. O overlay usa scrim Dark rgba(9,13,27,.68) / Light rgba(248,250,255,.72), blur 4px e camada 1250. A aplicação e portais preexistentes ou adicionados depois recebem `inert`; teclado e atalhos são interceptados em captura. O indicador fica fora da árvore bloqueada via Teleport. Erros Git e recuperação de autenticação explicitamente marcados podem assumir o controle acima do overlay. Não marcar formulários comuns como isentos. Restaurar os valores anteriores de `inert` e o foco conectado quando aplicável.

Atualizações automáticas e ações independentes usam indicadores locais/por repositório e o indicador discreto da barra de status. A espera ociosa da consulta longa `RepositoryWatch/GetUpdates` não representa processamento e não mantém spinner ativo. Não aplicar overlay global a Fetch em segundo plano.

O cliente HTTP registra requisições reais; leituras encerram em sucesso, erro ou cancelamento. Mutações recebem `X-GitCosmos-Execution-ID`. Uma resposta válida encerra o token HTTP, mas o escopo da funcionalidade deve continuar cobrindo a atualização posterior. Não confundir `emit` com uma Promise aguardável: listeners assíncronos precisam assumir seu estado antes de fechar o dialog.

`repository-actions.invalidate` transfere a responsabilidade para o store antes de disparar a atualização dos consumidores, reconciliando o catálogo e aguardando o próximo ciclo Vue. Assim, a indicação não depende do dialog que acabou de desmontar. Fetch preserva também seu estado por repositório durante a atualização final. Ações mutantes duplicadas ou conflitantes do mesmo repositório são recusadas enquanto a requisição anterior estiver ativa ou incerta; repositórios independentes continuam disponíveis. O lock Git do backend permanece a autoridade para diretórios compartilhados/worktrees.

## Reconciliação após perda de resposta

As operações atuais são executadas dentro da requisição HTTP; não foram convertidas em jobs. O middleware de rastreamento registra o identificador antes de chamar a aplicação e só o finaliza depois que o executor retorna ou lança exceção. IDs repetidos são recusados com erro localizado. Não são armazenados comandos, corpo da requisição, caminhos, saída Git ou credenciais.

`GET /api/Execution/GetStatus?id=<uuid>` mantém Controller → IService → Service → UseCase → IRepository. A implementação Infrastructure guarda recibos transitórios em memória: execuções ativas e os últimos 1024 resultados terminais. Não é histórico durável nem exige migration EF. O retorno usa `CustomResponse` e estados `running`, `completed`, `failed`, `cancelled`; `null` significa desconhecido, inclusive após reinício ou remoção por retenção. Cancelamento não significa rollback de efeitos já concluídos.

Sem resposta válida, o frontend mantém o recibo incerto fora do escopo do dialog. Uma consulta imediata, eventos online/focus e consultas a cada 5s enquanto houver pendências reconciliam o estado real. Esse intervalo agenda consultas; nunca determina a conclusão da operação. Consultas não reenviam comandos Git. Ao receber estado terminal, revalidar os dados antes de liberar o recibo. Se o recibo for desconhecido e a releitura funcionar, encerrar o loading e manter aviso explícito de resultado não confirmado; não presumir sucesso. Se o servidor continuar indisponível, manter aviso de incerteza sem overlay global ou animação infinita para a operação desconectada. O usuário pode consultar novamente.

Falhas HTTP/Git preservam os mecanismos anteriores, incluindo Cosmic Git Error e saída técnica original. Uma resposta perdida não pode ser reconstruída a partir do recibo, que contém somente o estado; o aviso não inventa diagnóstico técnico.

Na Milestone 7, os lotes revisados são submetidos ao executor do backend. O hub `/hubs/operations` transmite somente ID/revisão; o cliente relê snapshots persistidos e ignora revisões antigas. O monitor pertence ao layout da aplicação, não ao dialog. Cada item em execução possui loading próprio por repositório; as leituras de recuperação do histórico não ativam overlays de mutação. A reconexão faz apenas leituras, com fallback de consulta de 5 segundos sem SignalR e conferência de 30 segundos quando conectado. Esses intervalos não fazem Fetch nem recarregam páginas. Interrupção ou resultado desconhecido não autoriza repetição automática. Ver [guia operacional](operations-and-observability.md).

## Auditoria de integração

| Área | Fluxos cobertos |
| --- | --- |
| Shell e páginas | Inicialização, rotas lazy, conexão, Nexus, dashboard, workspaces e detalhes do repositório |
| Catálogo/workspaces | Criar/renomear/excluir, adicionar/remover vínculos, importar pastas, atualizar e selecionar diretório |
| Execução Git | Fetch/Pull/Push, Commit/Amend/Commit and Push, checkout, stage/unstage de arquivos e linhas, descarte e ignore |
| Integração/recuperação | Merge, rebase normal/interativo, prévias/reword, cherry-pick, revert, reset, continuar/abortar e conflitos |
| Recursos Git | Branches, tracking, worktrees, tags, remotes, teste de conexão, submódulos e stash/Snapshot |
| Consultas | Histórico, detalhes, diffs, árvores, comparação, conteúdo, histórico de arquivo e blame |
| Desktop e configurações | Ferramentas externas, console, Explorer, seleção de pastas, perfis e vínculos de autenticação |
| Lotes | Revisão e execução sequencial por repositório, Ring por item em processamento, escopo até a atualização final, pausa e resultados reais sem porcentagem fictícia |

O cliente HTTP fornece feedback compartilhado também para as consultas auxiliares e atualizações de segurança. Operações locais de UI sem processamento, como abrir um menu já carregado ou expandir um nó, não ganham atraso artificial.

## Validação

Testes preparados para componentes, escopos, concorrência, navegação, cancelamento, erros, estado incerto, foco/teclado/portais, registro backend e retenção. A cobertura mínima continua sendo 95%, sem exclusões novas. Compilar não comprova aprovação da suíte nem cobertura. Executar manualmente:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Test.ps1
```

Para executar a versão integrada atualizada:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
dotnet run --project .\src\backend\GitCosmos.API
```

Acesso: http://127.0.0.1:5210. Builds backend usam `-m:1`; Vitest permanece com um worker. A conferência visual isolada dos componentes não substitui a validação integrada das operações reais.

Atualizações locais silenciosas do catálogo (`GetExplorer`, `GetOverview`, `GetStatus`) não entram no registro global de loading. Leituras comuns podem ter feedback visual de leitura, mas `repositoryBusy` bloqueia somente mutações ou resultados incertos. O spinner de fetch do sidebar representa mutações, não leituras. Atualizar somente o estado local tem propriedade independente de fetch; não impede uma operação Git de começar. O fetch automático é restrito a uma tentativa na inicialização, mediante preferência, e não usa intervalos.
