# Preferências e salvamento das configurações

A página de configurações começa com **Preferências de usuário**, seguida de **Contas Git** e **Identidade Git global**. **Preferências de usuário** reúne Traduções, Histórico e avatares, expansão automática do sidebar e opções de abas. As demais preferências de exibição e comportamento permanecem nos seus próprios cards.

Os controles **Salvar** e **Descartar alterações**, no topo e no final da página, compartilham o mesmo rascunho. Antes do salvamento, alterações de preferências não mudam a configuração ativa. Descartar restaura os valores confirmados. Identidade global e ferramentas são carregadas antes de permitir seu salvamento; identidade sem alterações não é regravada no Git.

## Persistência

As preferências de interface usam `desktop_preferences.Json.UserPreferences`, preservando o JSON das ferramentas externas já existente. Não há mudança de esquema. `ApplicationSettings/GetPreferences` e `ApplicationSettings/SavePreferences` passam pelo controller, service, use case e repository. As regras de detecção de commits em lote continuam na tabela de preferências de histórico, incluídas no salvamento global. A identidade Git global continua gravada na configuração do Git, pois precisa ser reconhecida pelo próprio Git.

O banco restaura traduções, abas, histórico/avatares, demais preferências globais e por contexto, submenus automáticos e notificações de conexão na inicialização. O navegador conserva um cache. Quando ainda não existe configuração no banco, o primeiro salvamento importa os valores locais existentes. Falha ao carregar impede sobrescrever silenciosamente a configuração salva.

Login, cadastro/exclusão de contas e perfis e operações SSH continuam sendo ações explícitas em seus próprios dialogs. Credenciais não são incluídas no JSON de preferências. Uma falha durante o salvamento global é informada; etapas já concluídas permanecem salvas. Os campos pendentes continuam disponíveis para correção e nova tentativa.

## Sidebar

Selecione Branches, Remotes, Tags, Stashes e/ou Submódulos em **Expansão automática do sidebar**. A seleção pode ficar vazia. Ao expandir um repositório, somente os grupos escolhidos abrem automaticamente, inclusive ao expandir por uma ação do workspace. O usuário pode recolher grupos manualmente; a preferência é reaplicada na próxima expansão do repositório.

## Validação manual

- Alterar uma preferência, usar Descartar no topo e conferir que o valor anterior voltou.
- Alterar Traduções, histórico, abas e submenus; salvar pelo rodapé e conferir a atualização da interface.
- Reiniciar a aplicação ou usar outro navegador no mesmo computador e conferir que os valores são restaurados do banco.
- Desmarcar todos os submenus, salvar e expandir um repositório: nenhum grupo deve abrir automaticamente.
- Selecionar vários grupos, salvar e expandir: abrir somente os grupos escolhidos. Recolher um deles manualmente e repetir a expansão do repositório.
- Alterar a identidade global ou argumentos de ferramenta e descartar: conferir que o Git e as ferramentas não foram modificados.
- Informar argumentos JSON inválidos: o salvamento global deve informar erro antes de executar as etapas.

Testes automatizados e cobertura destas alterações aguardam execução manual pelo usuário.

O script `scripts/Test.ps1` usa saída de build isolada em `artifacts/test-build/backend`, impedindo que builds normais ou a inicialização da API sobrescrevam as assemblies instrumentadas pelo Coverlet. Uma trava evita execuções simultâneas do script sobre essa saída. Cada rodada imprime sua pasta própria de relatório em `artifacts/coverage/backend`, incluindo `backend.trx`; a checagem de 95% usa somente essa rodada. Assemblies inteiras sem hits são reportadas explicitamente, sem exclusão de código ou redução do limite.
