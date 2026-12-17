# Milestone 7 — Execução e observabilidade

Milestone concluída. Implementação entregue em 08/12/2026; validação funcional no Chrome e correções realizadas na sessão de 08–09/12/2026. O log manual de 09/12/2026 aprovou os 1.314 testes backend, com cobertura de 99,05% de linhas e 95,40% de branches. Após as correções e os testes complementares do frontend, o usuário confirmou em 09/12/2026 a aprovação dos testes e da cobertura mínima de 95%. Nenhuma suíte foi repetida pelo agente para registrar esse aceite.

## Como utilizar

1. No workspace, Nexus ou catálogo, organize os repositórios e escolha Todos ou Selecionados. A revisão mantém o contexto do workspace de origem.
2. Abra Fetch, Pull, Push ou Checkout em lote. Escolha **1, 2 ou 3** como paralelismo antes de revisar. O padrão é 1, respeitando a ordem de execução configurada. Com 2 ou 3, o início segue a ordem dos itens, mas a conclusão pode ocorrer fora dela.
3. Revise destinos, branches e comandos de cada repositório. Itens ignorados ou inválidos não entram na fila. Execute explicitamente os itens prontos.
4. A execução abre o painel **Operações**. Cada lote possui ID, estado, horários, contagem concluída/total, perfil efetivo e contexto de cada item. O progresso conta itens finalizados, sem estimar porcentagem de bytes do Git.
5. É possível fechar o dialog, navegar ou recarregar a página. A API continua responsável pelo lote aceito e o painel recupera o acompanhamento. Fechar a aplicação/API não equivale a concluir o lote.

Os tokens de revisão e as solicitações ficam somente em memória no backend. A conta e o perfil são resolvidos em um escopo novo imediatamente antes de cada execução. Continuam valendo prioridade do workspace, perfil alternativo explícito, fingerprint e bloqueio pelo diretório Git compartilhado. Mudança de estado/perfil após a revisão impede executar silenciosamente um plano desatualizado.

## Controles e falhas

| Situação | Comportamento | Ação do usuário |
|---|---|---|
| Parar após comandos em andamento | Não inicia novos itens; aguarda os já iniciados e deixa os restantes pausados | Conferir resultados; Continuar pendentes inicia somente os ainda não executados |
| Cancelar lote | Solicita cancelamento dos processos, cancela pendentes e preserva efeitos concluídos | Conferir arquivos, índice e operação Git pendente; cancelamento não é rollback |
| Falha conhecida de revisão/permissão/operação | Marca o item com falha e pausa os pendentes; itens em andamento podem terminar | Corrigir a causa; Continuar não repete itens com falha. Uma nova tentativa do item exige nova revisão |
| Cancelamento durante Git, falha desconhecida ou resultado parcial | Marca o resultado como não confirmado e cancela os pendentes | Conferir o estado real antes de qualquer nova mutação; não há repetição automática |
| Navegador desconectado | Recupera o snapshot persistido pelo mesmo ID, sem reenviar a submissão | Reconectar e consultar Operações |
| Reinício da API | Recupera registros incompletos como interrompidos; itens em execução ficam não confirmados e os pendentes são cancelados | Conferir o estado real e criar uma nova revisão quando apropriado |

O limite global é de **3 processos do executor coletivo**, até **16 lotes ativos/pausados**, com **100 repositórios por lote**. Lotes pausados ocupam uma posição até serem concluídos ou cancelados. Fluxos individuais mantêm seus próprios controles e compartilham o bloqueio Git existente.

## Histórico, eventos e segurança

- SQLite recebe estados e revisões antes de iniciar comandos, além dos horários/resultados posteriores. Existe uma migration aditiva `OperationHistory`, aplicada pelo mecanismo normal de inicialização.
- O histórico guarda ID, revisão, nomes de repositório/perfil, IDs de contexto, tipo de operação, estado, código de diagnóstico e horários. Não guarda corpos de requisição, tokens de revisão/autenticação, URLs, caminhos ou saída nativa do Git. O nome histórico do perfil não muda quando o perfil é renomeado posteriormente.
- A retenção mantém no máximo 500 execuções terminais e por até 30 dias; registros ativos não são eliminados. A limpeza ocorre ao iniciar a API e ao encerrar lotes. Não remove arquivos ou histórico Git.
- O hub `/hubs/operations` comunica somente ID/revisão. O frontend consulta a API e ignora revisões antigas. Reconexão não reexecuta comandos.
- Sem SignalR há consultas de leitura a cada 5 segundos; conectado, há conferência a cada 30 segundos. Essas consultas não fazem Fetch nem reabrem páginas/diffs. A visualização de páginas antigas continua consultando a primeira página para descobrir novas execuções.
- A fila não oferece retomada automática após reinício. Isso evita executar revisões antigas ou repetir efeitos parciais. Após a retenção, um registro deixa de ser consultável.
- As falhas nativas de Git do executor também abrem o dialog padrão de erro, com operação/repositório e diagnóstico sanitizado. **Detalhes do erro do Git** permite reabri-lo pelo item. A API mantém até 128 diagnósticos, limitados a 12.000 caracteres e por até 30 minutos, somente em memória. Eles não são gravados no SQLite, não são enviados pelo hub e desaparecem após reinício. Outros tipos de exception não são usados como saída Git. Esse recurso não é um log bruto persistente de comandos.

## Benchmark local

No painel Operações, abra **Benchmark local**, escolha o repositório e o nível de diagnóstico. A medição executa somente leituras locais de `status --porcelain=v1 -uno`, referências e até 100 commits. Não há Fetch, Push, alteração de configuração, arquivos ou índice por comandos de mutação. O nível detalhado acrescenta o tempo total às medidas individuais; não ativa logs de credenciais.

O relatório copiável contém ID do repositório, data, nível e tempos em milissegundos. Um repositório sem histórico é identificado como `historyUnavailable`; falhas de status/referências são reportadas como falha da medição. Cancelar a leitura interrompe a espera e descarta respostas antigas. Os tempos variam com disco, cache e carga da máquina e não são limites de desempenho garantidos.

## Checklist de validação manual

Usar somente o workspace de testes (atualmente **GitCosmos Tests**, ID 2), com **GitCosmosTest1** e **GitCosmosTest2**. Para testes de publicação, preferir remotos locais descartáveis. Não alterar repositórios de trabalho.

- [x] Com paralelismo 1, revisar um lote de Fetch nos dois repositórios. Executar e conferir ordem de início, destino e perfil por contexto; nenhum comando deve ocorrer apenas ao abrir o dialog ou revisar.
- [x] Repetir com paralelismo 2. Conferir contagem concluída/total, horários independentes e conclusão de ambos. Conclusão fora de ordem é permitida. O teste unitário preparado verifica o limite global de 3 com dois lotes concorrentes.
- [x] Durante um lote, fechar o dialog e abrir Operações. Conferir que a execução continua e os resultados anteriores permanecem. Recarregar a página e conferir que o mesmo ID reaparece, sem nova submissão.
- [x] Em uma operação suficientemente longa, usar Parar após comandos em andamento. Conferir que os já iniciados terminam e os pendentes ficam pausados. Continuar e conferir que nenhum item bem-sucedido é repetido.
- [x] Cancelar um lote com itens pendentes. Conferir que eles não executam; se algum Git já estava em andamento, conferir seu estado real e o aviso de resultado não confirmado. Não esperar desfazer alterações anteriores.
- [x] Preparar uma revisão, mudar temporariamente o HEAD limpo de GitCosmosTest1 para detached no mesmo commit e executar. Conferir falha de revalidação e ausência de repetição automática; restaurar main.
- [x] Com um remoto local inválido em GitCosmosTest1, provocar falha de Fetch. Conferir pausa dos pendentes e diagnóstico real no dialog padrão; reabrir o diagnóstico, cancelar pendentes e restaurar a configuração original.
- [x] Interromper e restaurar a API, conferindo aviso de desconexão, histórico preservado e reconexão. Em outra execução, usar limitação 3G no DevTools e recarregar imediatamente após submeter; conferir um único lote aceito, recuperado e concluído sem reenvio.
- [x] Reiniciar a API durante uma operação de teste. Conferir histórico como interrompido, sem retomada automática. Conferir arquivos e índice antes de iniciar outro lote.
- [x] Abrir Operações em outra aba e conferir atualização dos estados e horários. Exercitar Mais histórico e descobrir um novo lote após paginar. Nesta sessão havia menos de 20 registros; paginação com múltiplas páginas cheias permanece coberta pelos testes preparados.
- [x] Executar Benchmark nos dois níveis e copiar relatório. Conferir tempos não negativos, total apenas no detalhado e ausência de caminhos, URLs e credenciais. Cancelar uma leitura sob limitação 3G e conferir ausência de relatório tardio.
- [x] Conferir painel/controles em pt-BR, es e en, nos temas Cosmic Dark e Light; restaurar português/escuro ao terminar. Inspeção estática confirmou reutilização do CosmicProgressSpinner e sua regra prefers-reduced-motion; a preferência do Windows não foi alterada.
- [x] Executar os testes backend de retenção, limites da fila, concorrência, expiração e limitação dos diagnósticos, recuperação e idempotência. Aprovados no log manual de 09/12/2026, incluindo OperationQueueTests e OperationHistoryTests.
- [x] Confirmar suíte backend aprovada e cobertura mínima de 95%: 1.314 testes, linhas 99,05% e branches 95,40%.
- [x] Confirmar suíte frontend: o novo log manual de 09/12/2026 aprovou 144 arquivos e 1.695 testes, incluindo a integração de ordem/escopo do RepositoryOverview com o executor backend.
- [x] Confirmar testes e cobertura frontend mínima de 95% após os testes complementares. O usuário confirmou a aprovação em 09/12/2026. Os cenários complementares cobrem encerramento/reconexão com falha, leitura tardia de paginação, códigos de diagnóstico e isolamento de lotes, preservação de perfis, idioma real das requisições e comandos duplicados de benchmark. Limiares e exclusões preservados.

## Resultado da validação no Chrome

Somente os dois repositórios autorizados receberam operações Git. Nenhum commit, push ou publicação foi executado. O workspace usa o perfil **Pessoal**, identificado nos itens com contexto de workspace 2. Foram preservados os dois arquivos não rastreados que já existiam em GitCosmosTest2. Origin/uploadpack e main de GitCosmosTest1 foram restaurados; sua referência origin/main foi sincronizada novamente com o remoto original após os cenários de transporte local.

| Cenário | ID do lote | Resultado observado |
|---|---|---|
| Sequencial, dialog fechado e reload | `81bff932-78e2-419c-97c8-7ade721f0a23` | Dois sucessos, segundo iniciado após o primeiro terminar; mesmo ID recuperado |
| Paralelismo 2 | `14c7df5c-b4d9-4689-8817-b05a2001580d` | Inícios separados por cerca de 36 ms; dois sucessos |
| Parar e continuar | `789a4741-89f3-452b-908d-551ddfd53bf4` | Primeiro sucesso e segundo pendente; continuação executou somente o segundo |
| Cancelar durante Git | `62088e01-2604-4a1b-8095-6fdd76ae62b5` | Primeiro não confirmado, segundo cancelado; sem rollback ou retry |
| Reiniciar API durante Git | `3ab74e96-2e04-45f2-8300-422b9921097f` | Interrompido recuperado do SQLite; primeiro não confirmado, segundo cancelado |
| Revisão desatualizada | `9c089706-4468-462d-84f1-9c3573a98618` | Falha de revisão, pendente cancelado; contador do transporte lento não aumentou |
| Falha Git local e diagnóstico | `a04ada48-efd1-44ca-8b1f-a7f224d82a57` | Diagnóstico real do caminho inexistente exibido/reaberto no dialog padrão |
| Resposta de submissão interrompida sob 3G | `4d97e351-e7e3-4351-a476-846cb1753b56` | Um único lote novo, recuperado após reload e concluído com dois sucessos |

O histórico ficou com 10 registros de teste e zero ativos ao encerrar os cenários; os registros adicionais de falha pertencem à preparação/restauração do transporte de teste. Consulta SQLite somente de leitura confirmou zero snapshots contendo o diagnóstico nativo. Os diagnósticos permaneceram transitórios. A limitação de rede foi removida, DevTools e a aba adicional foram fechados, e o Chrome foi devolvido maximizado.

Benchmark: GitCosmosTest1 teve medidas de aproximadamente 110–123 ms por leitura no resumo e total detalhado de 359,19 ms. GitCosmosTest2 teve total detalhado de 705,40 ms. Os relatórios copiáveis continham somente ID, data, nível e medidas; a mensagem de sucesso agora diz **Relatório copiado**.

Correções desta validação: diagnóstico Git perdido pelo executor coletivo; texto do paralelismo; confirmação da cópia do relatório; rótulo de itens cancelados e mensagem de recuperação para itens que nunca iniciaram. A proteção para históricos antigos também trata item cancelado como cancelado mesmo quando o código antigo era interrupted. Os testes dessas correções foram executados manualmente pelo usuário, que confirmou a aprovação das suítes e da cobertura da versão corrigida. Esse aceite conclui a Milestone 7.

Validação completa:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Test.ps1
```

Atualizar e executar a aplicação integrada (interromper a instância atual antes):

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
dotnet run --project .\src\backend\GitCosmos.API
```

Abrir [GitCosmos local](http://127.0.0.1:5210/). A compilação não comprova testes nem cobertura. Com o aceite da Milestone 7 registrado, a próxima etapa planejada é a Milestone 7.5.

### Atualizações locais e fetch de inicialização

As leituras de estado local do catálogo e o monitor de alterações não executam fetch. Elas não bloqueiam a revisão nem a execução de lotes e não acionam o spinner global ou o ícone de fetch do sidebar. As operações Git que alteram o repositório e os resultados ainda incertos continuam protegidos contra execução simultânea no mesmo repositório.

A preferência **Fazer fetch ao abrir o GitCosmos** substitui a configuração de fetch por intervalo. Desativada por padrão, pode ser salva nas configurações globais ou herdada por contexto. Quando habilitada, permite um único lote de fetch após carregar o catálogo e as preferências, com a aplicação visível e sem operações em andamento. Não há temporizador, nova tentativa automática nem repetição ao navegar. Valores antigos de intervalo são mantidos apenas para compatibilidade de preferências e não agendam operações.

Validação manual deste incremento (pendente):

- [ ] Com a preferência desativada, manter o aplicativo aberto, editar arquivos de teste e conferir atualização local sem novos fetches, spinner de fetch ou bloqueio de revisão.
- [x] Revisar e executar lotes com o paralelismo máximo nos dois repositórios de teste enquanto ocorrem leituras locais, sem “Revisão bloqueada” indevida. As proteções de mutação/resultado incerto permanecem cobertas pelos testes preparados, cuja execução atual continua manual.
- [x] Habilitar e salvar o fetch de inicialização somente no workspace de teste. Conferir um único lote com a aplicação visível; navegar e aguardar não devem iniciar outros fetches. Restaurar a preferência desativada e reabrir sem novo lote.
- [x] Validar que falhas no fetch de inicialização ficam visíveis no histórico e no diagnóstico Git, sem repetição automática. Remoto local inexistente temporário somente em GitCosmosTest1; configuração restaurada e 60 segundos sem novo fetch.
