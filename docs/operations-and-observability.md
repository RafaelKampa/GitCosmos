# Milestone 7 — Execução e observabilidade

Implementação entregue em 08/12/2026. Builds verificados; testes, cobertura e validação integrada desta versão aguardam execução manual. O aceite informado pelo usuário antes deste incremento refere-se à versão anterior.

## Como utilizar

1. No workspace, Mission Control ou catálogo, organize os repositórios e escolha Todos ou Selecionados. A revisão mantém o contexto do workspace de origem.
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
- Este histórico operacional não substitui os dialogs de diagnóstico Git das operações individuais nem um log bruto de comandos.

## Benchmark local

No painel Operações, abra **Benchmark local**, escolha o repositório e o nível de diagnóstico. A medição executa somente leituras locais de `status --porcelain=v1 -uno`, referências e até 100 commits. Não há Fetch, Push, alteração de configuração, arquivos ou índice por comandos de mutação. O nível detalhado acrescenta o tempo total às medidas individuais; não ativa logs de credenciais.

O relatório copiável contém ID do repositório, data, nível e tempos em milissegundos. Um repositório sem histórico é identificado como `historyUnavailable`; falhas de status/referências são reportadas como falha da medição. Cancelar a leitura interrompe a espera e descarta respostas antigas. Os tempos variam com disco, cache e carga da máquina e não são limites de desempenho garantidos.

## Checklist de validação manual

Usar somente o workspace **Teste**, com **GitCosmosTest1** e **GitCosmosTest2**. Para testes de publicação, preferir remotos locais descartáveis. Não alterar repositórios de trabalho.

- [ ] Com paralelismo 1, revisar um lote de Fetch nos dois repositórios. Executar e conferir ordem de início, destino e perfil por contexto; nenhum comando deve ocorrer apenas ao abrir o dialog ou revisar.
- [ ] Repetir com paralelismo 2. Conferir contagem concluída/total, horários independentes e conclusão de ambos. Conclusão fora de ordem é permitida. O teste unitário preparado verifica o limite global de 3 com dois lotes concorrentes.
- [ ] Durante um lote, fechar o dialog e abrir Operações. Conferir que a execução continua e os resultados anteriores permanecem. Recarregar a página e conferir que o mesmo ID reaparece, sem nova submissão.
- [ ] Em uma operação suficientemente longa, usar Parar após comandos em andamento. Conferir que os já iniciados terminam e os pendentes ficam pausados. Continuar e conferir que nenhum item bem-sucedido é repetido.
- [ ] Cancelar um lote com itens pendentes. Conferir que eles não executam; se algum Git já estava em andamento, conferir seu estado real e o aviso de resultado não confirmado. Não esperar desfazer alterações anteriores.
- [ ] Preparar uma revisão, mudar a branch em um console dos repositórios de teste e executar. Conferir falha de revalidação, preservação dos sucessos e ausência de repetição automática.
- [ ] Com um remoto local inválido em repositório descartável, provocar falha de Fetch. Conferir pausa dos pendentes e mensagem para revisar; corrigir a configuração e criar nova revisão para o item que falhou.
- [ ] No DevTools, interromper a conexão durante uma execução e restaurá-la. Conferir retorno do acompanhamento por leitura do mesmo ID e ausência de segunda execução. Perder a resposta de submissão deve levar à reconciliação, não ao reenvio.
- [ ] Reiniciar a API durante uma operação de teste. Conferir histórico como interrompido, sem retomada automática. Conferir arquivos e índice antes de iniciar outro lote.
- [ ] Abrir Operações em outra aba e conferir atualização dos estados e horários. Carregar uma página antiga do histórico e iniciar um novo lote na primeira aba; a segunda deve descobrir o novo registro.
- [ ] Executar Benchmark nos dois níveis e copiar relatório. Conferir status/referências/histórico, tempos não negativos, total apenas no detalhado e ausência de caminhos, URLs e credenciais. Cancelar uma leitura e conferir ausência de relatório tardio.
- [ ] Conferir o painel e os novos controles em pt-BR, es e en, nos temas Cosmic Dark e Light e com redução de movimento do sistema.
- [ ] Executar as suítes completas abaixo, confirmar testes aprovados e cobertura mínima de 95%. Os cenários automatizados preparados incluem persistência SQLite, retenção, recuperação, identidade da submissão, concorrência, falhas, cancelamento, eventos, UI e benchmark.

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

Abrir [GitCosmos local](http://127.0.0.1:5210/). A compilação não comprova testes nem cobertura. A Milestone 7.5 permanece como próxima implementação após validar esta etapa.
