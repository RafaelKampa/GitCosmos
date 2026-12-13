# Operações Git avançadas — Milestone 9

As operações estão no botão **Avançado** da toolbar de cada repositório. O contexto do workspace e o perfil efetivo continuam sendo respeitados. Consultas não executam mutações. As demais ações exigem **Revisar** e **Executar**: confira os comandos antes de confirmar. Uma revisão deixa de valer se o estado local, as referências, a configuração, o perfil ou as opções mudarem.

Git Flow e Git LFS são extensões opcionais instaladas separadamente do GitCosmos. A consulta de dependências informa sua disponibilidade. A ausência de uma delas não impede o uso das outras operações.

- **Git Flow:** informe branches distintas de produção/desenvolvimento e os prefixos. A branch de produção deve existir e o working tree deve estar limpo. A configuração é local ao repositório; o desenvolvimento é criado a partir da produção quando necessário. Os ciclos completos de feature/release/hotfix continuam fora desta etapa.
- **LFS:** configure padrões como `*.psd`, consulte locks do remoto e execute Fetch/Pull. Configurar o padrão prepara a integração local e altera `.gitattributes`; revise e versione esse arquivo. Isso não migra automaticamente arquivos já presentes no histórico. Prune exige confirmação e verifica a presença remota antes de remover objetos locais. Desinicializar remove a integração local, sem converter arquivos nem apagar regras de `.gitattributes`.
- **Patches:** importe ou cole um patch de até 1 MB. Confira o conteúdo e, opcionalmente, informe os arquivos que deseja incluir, um por linha. Vazio inclui todos. A revisão mostra os arquivos e executa `git apply --check`. A opção de Stage também exige correspondência com o índice. A aplicação não cria commit. Caminhos externos, metadados `.git` e links simbólicos não são aceitos.
- **Bisect:** comece em uma árvore limpa, informe uma revisão boa ancestral da revisão ruim e revise. Teste o commit selecionado pelo Git e use Bom/Ruim/Pular. A saída informa os próximos candidatos ou o primeiro commit ruim. Consulte o estado para reler o log e o HEAD. Use Encerrar bisect para voltar à posição original; não inicie outra mutação durante a busca.
- **Reflog e commits não alcançáveis:** são consultas separadas do histórico comum, em páginas de 50 entradas. Não apagam objetos, recriam branches ou fazem reset. O Reflog representa eventos locais; a consulta de não alcançáveis desconsidera raízes do Reflog e não usa `--lost-found`.
- **Primeiro pai:** habilite a opção em Preferências → Histórico e avatares, globalmente ou por contexto. Ela consulta o Git com `--first-parent`, em vez de apenas recolher visualmente o grafo; a paginação fica vinculada a esse modo.
- **Fetch avançado:** escolha um remoto ou todos, Prune explicitamente e tags automáticas/todas/nenhuma. Todos os remotos são etapas separadas; uma falha interrompe as seguintes. O Fetch comum mantém seu comportamento anterior.
- **Pull avançado:** escolha Fast-forward only, Merge ou Rebase e a branch do remoto. O padrão permanece fast-forward only. Merge/Rebase podem deixar uma operação pendente: resolva pelas ferramentas existentes e use Continuar ou Abortar. Não há stash, force push ou repetição automática.
- **Etapas posteriores:** atualizar submódulos após checkout e publicar após commit são preferências explícitas por contexto, inicialmente desligadas. A publicação continua exigindo revisão. A atualização de submódulos usa checkout recursivo, sem atualizar para o HEAD arbitrário dos remotos. Se falhar após o checkout, este permanece concluído e o erro informa a etapa que falhou.
- **Clone:** os dialogs existentes incluem branch inicial opcional e submódulos. O preview conserva as opções até a confirmação. Branch vazia utiliza o padrão remoto. O clone continua usando diretório temporário próprio e preserva o destino se a vinculação posterior falhar.

Falha ou cancelamento não significa rollback. Confira o resultado de cada etapa e atualize o estado antes de preparar outra revisão. Mensagens técnicas do Git usam o dialog de erro padrão; não reenvie automaticamente uma mutação quando a resposta for desconhecida.

## Checklist manual

Use somente o workspace **GitCosmos Tests**, com **GitCosmosTest1** e **GitCosmosTest2**, em branches descartáveis. Os testes abaixo ainda aguardam validação na interface.

- [ ] Expandir um repositório no sidebar: Branches abre junto. Recolher Branches, confirmar que permanece recolhido e depois recolher/reabrir o repositório: Branches abre novamente, sem navegar de página.
- [ ] Consultar dependências, HEAD e bisect; repetir com a extensão indisponível e conferir que a operação correspondente é bloqueada antes de escrever.
- [ ] Inicializar Git Flow em árvore limpa com produção existente e desenvolvimento novo; conferir configuração local, prefixos e branch criada. Repetir com desenvolvimento existente e verificar que não foi recriado.
- [ ] Configurar um padrão LFS; conferir `.gitattributes`. Consultar locks, executar Fetch e Pull com remoto de teste compatível. Revisar Prune/desinicialização e validar a confirmação, os avisos e os efeitos reais.
- [ ] Importar patch válido, revisar e aplicar; repetir com seleção de arquivos, Stage habilitado e patch incompatível. A falha deve preservar arquivos não envolvidos e mostrar o diagnóstico.
- [ ] Revisar patch e editar um arquivo envolvido externamente antes de executar: exigir nova revisão. Tentar um caminho fora do repositório: rejeitar.
- [ ] Iniciar bisect com revisões boa/ruim conhecidas. Classificar candidatos, testar Pular, identificar o resultado e encerrar. Reabrir o dialog durante a busca e conferir HEAD/log.
- [ ] Consultar várias páginas do Reflog e de commits não alcançáveis sem alterar referências nem criar arquivos de recuperação.
- [ ] Ativar/desativar primeiro pai, filtrar por branch e paginar. Conferir o grafo e que uma página de outro modo não é reutilizada.
- [ ] Fazer Fetch em um e em todos os remotos, com e sem Prune e com as três opções de tags. Provocar falha no segundo remoto e conferir a preservação do primeiro resultado.
- [ ] Fazer Pull nas três estratégias, incluindo divergência e conflito em branches descartáveis; resolver/continuar ou abortar, sem repetição automática.
- [ ] Ativar atualização de submódulos no contexto, revisar checkout e conferir as duas etapas; provocar falha no submódulo e verificar que o checkout permaneceu concluído.
- [ ] Ativar publicação após commit e conferir que o envio nunca ocorre antes da revisão, inclusive em lote. Provocar rejeição do Push e conferir que o commit local permanece.
- [ ] Revisar clone com branch/submódulos, alterar um campo antes de confirmar e conferir que a revisão antiga é descartada; validar clone e branch inicial em destino de teste.
- [ ] Cancelar consulta e operação demorada; conferir liberação do loading, aviso de efeitos parciais e ausência de reenvio automático.
- [ ] Validar os novos controles em pt-BR/en/es, Cosmic Dark/Light, teclado e rolagem dos dialogs.
- [ ] Executar suítes unitárias e confirmar cobertura mínima de 95% antes do aceite final da Milestone 9.
