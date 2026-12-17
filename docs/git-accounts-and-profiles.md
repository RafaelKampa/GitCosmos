# Contas Git e perfis por contexto — Milestone 6.5

## Estado

Milestone 6.5 concluída e validada por confirmação do usuário em 08/12/2026, incluindo os cenários funcionais, suítes unitárias e cobertura mínima de 95%. As marcações de aceite abaixo registram essa confirmação; o agente não executou novamente as suítes nem recebeu novos percentuais ou logs nesta atualização. OAuth de Azure DevOps e outros provedores permanece futuro, fora deste aceite.

### Histórico da validação parcial no Chrome — 08/12/2026

Contas previamente conectadas pelo usuário: duas GitHub e uma Azure. Operações de teste limitadas ao workspace **Teste** e ao **GitCosmosTest1**; nenhum push ou commit foi realizado. O workspace Latam e os perfis originais não foram modificados. As marcações anteriores do usuário foram preservadas. Este histórico descreve somente o que foi observado pelo agente antes da confirmação final do usuário.

- [X] Testar conexão das três contas: todas retornaram **Conexão verificada**.
- [X] Listar repositórios nas três contas: as duas contas GitHub retornaram conjuntos distintos; Azure retornou os repositórios da organização.
- [X] Cancelar o login antes de gerar código e fechar após gerar código, sem autorizar no provedor: os dialogs fecharam e as três contas permaneceram cadastradas. A ausência de polls no servidor após cancelamento não foi medida nesta inspeção visual.
- [X] Simular Offline somente na aba pelo DevTools e iniciar login: mensagem **Não foi possível comunicar com o backend**, sem sucesso/código ou cadastro. O Network mostrou uma requisição Begin falha, sem repetição do login durante a observação. Restaurado **No throttling**, fechado o dialog/DevTools e recarregada a página: três contas, dois perfis e estado **Pronto** preservados. Isso cobre falha navegador–backend, não queda backend–GitHub durante uma autorização em andamento.
- [X] Criar um perfil HTTPS temporário associado à conta GitHub pessoal: host e usuário foram preenchidos pela conta.
- [X] Aplicar esse perfil somente no workspace Teste e verificar nome/e-mail efetivos. Executar Fetch no GitCosmosTest1: carregamento encerrou sem dialog de erro. Isso não comprova uma restrição de acesso exclusiva daquela conta.
- [X] Selecionar explicitamente a configuração da máquina no workspace Teste e verificar a mudança da identidade efetiva. Restaurar o perfil original **Pessoal** e excluir o perfil temporário.
- [X] Conferir textos de contas em português, espanhol e inglês; alternar Cosmic Light/Dark. Restaurados português e tema escuro. Não equivale à auditoria de todos os formulários/erros/atalhos.
- [X] Exibir fotos circulares dos dois perfis pelo Gravatar nos temas claro e escuro, com explicação da origem e link. O hash usa o e-mail do autor; ausência de imagem mantém as iniciais. O botão da listagem de repositórios da conta passa a ser **Clonar**.

**Configuração encontrada:** os perfis Pessoal e Trabalho usam **Credenciais existentes da máquina**, sem conta HTTPS associada. Login da conta não muda esse vínculo automaticamente. Para autenticar com uma conta conectada, edite o perfil, selecione HTTPS e escolha **Conta de autenticação**, ou crie o perfil pelo card da conta. A explicação geral da interface foi ajustada para tornar essa distinção explícita.

**Pré-requisitos registrados antes do aceite final (histórico):**

| Cenários anteriormente pendentes | Pré-requisito registrado na inspeção |
|---|---|
| Reconexão correta/incorreta, rotação/revogação, recusa no provedor, desconectar/remover contas reais | Participação do usuário no provedor e autorização específica para alterar credenciais/acessos existentes. Os acessos atuais foram preservados. |
| Renovação após vencimento e código expirado | Aguardar vencimento real e acompanhar a resposta; conexão atual não comprova renovação. |
| Mesmo repositório em dois workspaces, três perfis e concorrência | Segundo workspace de testes autorizado; a restrição vigente permite somente Teste. Não usar Latam. |
| Acesso exclusivo por conta, Pull/Push, rejeição e resultados parciais | Remotos de teste com permissões distintas e publicação autorizada. Listagens distintas não comprovam isolamento de escrita. |
| Clone pela listagem | Destino de clone descartável autorizado além dos dois diretórios existentes; não sobrescrever os repositórios de teste. |
| SSH, geração e chave protegida | Nenhuma chave foi exibida e o serviço ssh-agent não está instalado; ssh-add/ssh-keygen existem. A geração/cadastro de nova credencial requer participação do usuário. |
| Queda backend–provedor e monitoramento de cinco minutos com falha/recuperação | Cenário controlado do backend; Offline do DevTools cobre somente navegador–backend. Não desativar a rede da máquina. |
| Migration em reinicialização, inspeção do banco/navegador e redaction completa | Comparação antes/depois e inspeção específica; não comprovados por esta navegação. |
| Todos os formulários, erros e teclado; saída da página durante poll | Completar a matriz funcional; alternar idiomas/temas e fechar o dialog cobre somente parte dela. |
| Suítes unitárias e cobertura >=95% | Execução manual pelo usuário, conforme preferência vigente. Build frontend aprovado; testes de Gravatar e rótulo Clonar atualizados, ainda sem execução. |

Em 08/12/2026, o usuário confirmou a conclusão de todos os testes da milestone e solicitou marcar os checklists. Esses itens históricos deixam de representar pendências atuais; o aceite final está registrado nos checklists e no README.

Em 08/12/2026, o usuário forneceu o Client ID público do registro OAuth próprio do GitCosmos e autorizou o Device Flow do GitHub.com. Não é necessário Client Secret. Login OAuth de Azure DevOps e demais provedores continua futuro; o fluxo por token permanece disponível para eles e para GitHub Enterprise.

## Entrar com GitHub pelo navegador

1. No cadastro OAuth do GitCosmos no GitHub, mantenha **Enable Device Flow** habilitado. O Client ID público está incorporado ao cliente de autenticação do backend; nenhum Client Secret é distribuído.
2. Abra **Configurações → Contas Git → Entrar com GitHub**. Informe um nome para identificar a conta e clique em **Entrar com GitHub** no dialog.
3. Copie o código exibido e clique em **Abrir GitHub**. Confira a conta selecionada no navegador, informe o código e revise as permissões antes de autorizar. Os escopos solicitados são `repo`, `read:user` e `offline_access`: acesso a repositórios públicos/privados, identificação da conta e renovação do acesso. Restrições de organizações/SSO continuam sendo aplicadas pelo GitHub.
4. O dialog consulta o resultado respeitando o intervalo do GitHub e fecha quando a conta é cadastrada. O usuário é obtido da API do provedor, sem solicitar a senha no GitCosmos. Nenhum token de acesso/renovação ou device code é devolvido ao navegador, persistido no SQLite ou salvo no localStorage.
5. Crie um perfil vinculado à conta e configure o workspace/repositório, como no fluxo abaixo. O login não escolhe autor de commits nem altera vínculos existentes automaticamente.

**Reconectar pelo navegador** no card de uma conta GitHub.com mantém seu ID e os perfis vinculados. A conta autorizada deve corresponder ao usuário mostrado no dialog; outra conta é recusada. Para outra identidade, use um novo cadastro. Uma identidade já cadastrada deve ser reconectada pelo card existente.

Cancelar/fechar o dialog interrompe as consultas e invalida a sessão local; não revoga autorizações do provedor, desconecta uma conta existente ou desfaz um cadastro já concluído. Sessões abandonadas expiram, inclusive após perda de conexão; reiniciar a API exige novo código. Expiração, recusa ou falha mostram erro no dialog e exigem ação explícita para gerar outro código. Sessões são limitadas e temporárias, sem constituir histórico de operações. Se uma resposta se perder, use **Conferir resultado** enquanto a sessão existir para consultar o mesmo login; um cadastro concluído não é repetido.

Antes de consultar uma conta ou executar Git com seu perfil, o backend verifica o vencimento e renova o acesso quando necessário. Consultas concorrentes compartilham a renovação, e a identidade é conferida novamente antes de guardar o refresh token rotacionado. Desconectar coordena a remoção do segredo com a renovação em andamento. A referência/revisão da conta e os perfis permanecem estáveis durante a renovação normal. Credenciais revogadas/refresh expirado pedem reconexão; não há fallback para outra conta nem repetição automática de uma operação Git. Um acesso já obtido por uma operação em andamento não pode ser retirado retroativamente ao desconectar.

Referência: [Device Flow e renovação no GitHub](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow).

### Checklist manual do login GitHub

- [X] Entrar com uma conta, conferir usuário/nome e listar seus repositórios; criar um perfil e executar Fetch em um repositório autorizado.
- [X] Conectar uma segunda conta e conferir que cada perfil/contexto usa a identidade correta, sem alterar a configuração Git global.
- [X] Reconectar pelo card correto e conferir que ID/perfis foram preservados; autorizar outra conta no navegador e conferir a recusa.
- [X] Cancelar antes/depois de gerar o código, fechar o dialog e sair da página durante uma consulta; conferir que não há novos polls/cadastro tardio.
- [X] Deixar o código expirar e recusar a autorização no GitHub; conferir mensagens e geração explícita de novo código.
- [X] Interromper a rede durante o login; conferir que a falha não é apresentada como sucesso e não há repetição automática.
- [X] Com token expirável, aguardar a renovação e conferir que consultas/Fetch continuam funcionando; revogar a autorização no GitHub e conferir que a reconexão é solicitada.
- [X] Desconectar e conferir que os perfis continuam vinculados, porém não passam a usar a conta global automaticamente.
- [X] Rodar as suítes e conferir cobertura mínima de 95%; os testes novos usam HTTP/cofre simulados, sem contas reais.

## Configurar e usar

Os cards de **Contas Git** exibem as ações no topo, os metadados e o estado da credencial em linhas próprias, e **Notificações de conexão** junto ao seu checkbox. O intervalo é configurado no campo compacto ao lado do label; a explicação aparece logo abaixo. O botão de atualização com ícone Fetch branco apenas recarrega a lista de contas. O tema permanece no header. O idioma (PrimeVue) fica em **Preferências de usuário → Preferências de Idioma**, acima da opção de traduzir termos Git, mantendo a preferência de idioma do navegador.

Em **Contas e perfis Git**, o card **Perfis** reúne **Cadastrar novo perfil** como primeira opção, seguido dos perfis existentes. O botão com ícone de atualização no cabeçalho recarrega somente a lista de perfis, sem executar Fetch ou testar contas. A informação e o link do Gravatar ficam no rodapé do card.

As ações de perfil/conta nas configurações usam os SVGs Cosmic fornecidos, com nomes acessíveis e dicas ao passar o mouse. Os dialogs mantêm os textos de confirmação. As variantes coloridas estão em `src/frontend/src/shared/assets/icons/actions/cosmic-violet`, e as brancas em `src/frontend/src/shared/assets/icons/actions/white`; o pacote completo de 16 arquivos foi preservado, inclusive os ícones ainda sem uso.

O ícone **?** no cabeçalho de **Contas Git** abre **Como conectar contas Git e SSH**. Expanda o tópico do provedor para conferir como gerar a credencial, preencher servidor/usuário/token e escolher permissões. A ajuda inclui a configuração de SSH, prioridade dos perfis, erros comuns e links oficiais, em português, espanhol e inglês. Abrir/fechar a ajuda não testa conexões, envia credenciais ou modifica contas.

1. Abra **Configurações → Contas Git → Adicionar / atualizar conta**.
2. Informe nome, provedor, servidor e usuário. Cole um token criado no próprio provedor com acesso à sua conta, às consultas da API e às operações Git pretendidas. O cadastro valida a credencial antes de salvar.
3. Use **Cadastrar novo perfil** no card da conta. Informe nome/e-mail do autor e salve. Em um perfil HTTPS existente, selecione a conta no campo **Conta de autenticação**. Os perfis antigos sem conta associada continuam usando o Credential Manager da máquina por compatibilidade, conforme indicado no formulário.
4. Abra a engrenagem do workspace ou repositório e vincule o perfil. Os campos de identidade efetiva são somente leitura; altere a identidade no perfil ou selecione a configuração da máquina.
5. Execute Fetch/Pull/Push normalmente. O workspace tem prioridade sobre o repositório; fora de workspace usa-se o perfil do repositório. A seleção explícita da configuração da máquina no workspace também tem prioridade.

Exemplo: repositório com perfil A, workspace 1 com B e workspace 2 com C. O mesmo diretório usa B ou C conforme a origem da operação e A no catálogo individual. Nenhum desses contextos regrava a configuração global ou troca o perfil permanente dos outros.

**Repositórios** no card da conta lista páginas de até 50 entradas e permite filtrar a página, copiar URLs e abrir a clonagem. Para clonar, escolha um perfil vinculado àquela conta. A clonagem acontece no catálogo individual e preserva a seleção nas etapas de prévia/execução; depois de adicionar o repositório, configure seu perfil permanente ou vincule-o ao workspace desejado. A seleção usada na clonagem não altera bindings existentes.

### Servidores e particularidades

| Provedor | Endereço de exemplo | Observações |
|---|---|---|
| GitHub | `https://github.com` | O usuário informado deve corresponder ao usuário do token. |
| GitHub Enterprise | `https://git.example.com` | API relativa em `/api/v3`. |
| Azure DevOps Services | `https://dev.azure.com/organizacao` | Conta cadastrada por organização; listagem da organização, paginada localmente. |
| GitLab | `https://gitlab.com` | Usuário do token precisa corresponder ao informado. |
| GitLab Server | `https://gitlab.example.com` | API relativa em `/api/v4`. |
| Gitea | `https://gitea.example.com` | API relativa em `/api/v1`. |
| Bitbucket Cloud | `https://bitbucket.org/workspace` | Use o e-mail Atlassian na conta. A listagem exige um workspace explícito e usa a API por workspace, sem endpoint global descontinuado. Para Git, o usuário técnico do API token é aplicado internamente. |
| Bitbucket Server/Data Center | `https://bitbucket.example.com` | API relativa em `/rest/api/latest`; suporte depende da versão e permissões do servidor. |

Os servidores usam HTTPS na porta padrão, validação TLS e não seguem redirects autenticados. Não são aceitas senhas/tokens embutidos na URL. Os adaptadores foram implementados, mas precisam de validação em instalações reais, especialmente versões de servidores próprios.

## Chaves SSH

Em **Configurações → Chaves SSH**, o aplicativo descobre pares em `%USERPROFILE%\.ssh`, mostra somente o caminho privado e o conteúdo público, oferece cópia e consulta a disponibilidade do agente. Copie o caminho para um perfil SSH e cadastre a chave pública no provedor manualmente.

**Gerar chave Ed25519** exige confirmação de que a chave será criada sem senha, com nome `gitcosmos-<nome>`, sem sobrescrever arquivos. Para chave protegida por senha, gere-a externamente e carregue-a no agente antes de usar. O GitCosmos não solicita a passphrase. Não remove chaves existentes nem altera `known_hosts` ou o agente automaticamente.

Perfis SSH usam a chave escolhida com `IdentitiesOnly` e sem herdar outras identidades de `ssh_config`. Use o hostname real na URL: aliases/proxies dependentes daquele arquivo não são aplicados. Uma URL HTTPS com perfil SSH é recusada, assim como SSH/HTTP com uma conta HTTPS explícita; adapte a URL ou escolha um perfil compatível. Submódulos com outro servidor/transporte podem exigir configuração própria e uma operação separada.

## Credenciais, atualização e falhas

SQLite armazena metadados em `git_accounts` e o vínculo opcional `git_profiles.git_account_id`. O segredo fica no Windows Credential Manager sob uma chave exclusiva do GitCosmos, separado das credenciais de outros clientes. O estado **Credencial armazenada** indica presença local; **Testar conexão** verifica o provedor naquele momento.

A execução usa a credencial por processo, sem segredo nos argumentos/URLs/configuração Git persistente. O contexto é isolado por operação; diagnósticos removem o token e sua representação Basic. Para contas HTTPS explícitas, helpers herdados são desativados, assim como trace herdado e redirects. A identidade usada na API do provedor é separada da autoria dos commits.

- **Atualizar token:** edite a conta; um token novo é validado antes da troca. Deixe vazio apenas para manter a credencial no mesmo provedor, servidor e usuário. Alterar esses dados exige novo token.
- **Desconectar:** remove o segredo local, preserva metadados e perfis e bloqueia novas operações com aquela conta. Não revoga o token no provedor e não usa a conta global automaticamente.
- **Remover conta:** remove um cadastro local sem revogar o token. É bloqueado enquanto houver perfil ativo associado; altere/remova os perfis antes.
- **Credencial expirada/permissão insuficiente:** o erro é informado; escolha outro perfil ou cadastre um novo no fluxo de recuperação. Nenhuma operação é repetida automaticamente.
- **Revisão já preparada:** atualizar/desconectar a conta altera sua revisão, que participa do fingerprint das operações. Refaça a revisão após a mudança.
- **Falha de rede durante cadastro/rotação/remoção:** releia a listagem antes de repetir, pois a persistência pode ter sido concluída. Não se promete transação distribuída entre SQLite, cofre e provedor.

## Notificações opcionais

No card da conta, **Notificações de conexão** habilita consultas a cada 5, 15 ou 60 minutos enquanto o aplicativo está visível. Por padrão ficam desativadas. O intervalo e os IDs/nomes das contas habilitadas são preferências do navegador; nenhum segredo é salvo ali.

As consultas são sequenciais, sem Git/fetch, overlay de carregamento, repetição de mutações ou recarga de histórico/dashboard. Somente mudanças entre falha e recuperação geram avisos não bloqueantes. Os avisos não distinguem token inválido de indisponibilidade da rede sem nova verificação. Fechar o aplicativo encerra o monitoramento; não são notificações do Windows nem de issues/PRs.

## Checklist de validação manual

- [X] Reiniciar a API e confirmar que a migration `GitAccounts` preservou workspaces, repositórios, perfis e bindings anteriores.
- [X] Cadastrar duas contas do mesmo provedor e conferir que o token nunca aparece na listagem, URL, comando, diagnóstico ou armazenamento do navegador.
- [X] Criar perfis A/B/C e configurar o mesmo repositório individualmente com A e em dois workspaces com B/C. Usar repositórios de teste autorizados.
- [X] Conferir Fetch/Pull/Push e testes de conexão em um remoto acessível apenas a cada conta. Uma conta sem permissão deve falhar e não tentar a conta global.
- [X] Testar configuração explícita da máquina no workspace e herança do perfil do repositório quando o workspace não tiver substituição.
- [X] Clonar pela listagem de uma conta com perfil associado; conferir o acesso ao remoto e o cadastro local. Configurar depois o binding permanente pretendido.
- [X] Trocar um token depois de preparar uma operação e confirmar a exigência de nova revisão. Não repetir mutações com resultado incerto.
- [X] Desconectar uma conta em uso: configuração permanece visível, novas operações falham com identificação do perfil e não há fallback. Reconectar e repetir somente por ação explícita.
- [X] Tentar remover uma conta em uso e conferir o bloqueio. Remover uma conta sem perfis ativos e conferir a preservação das contas dos outros clientes.
- [X] Listar/copiar chave pública SSH; testar uma chave existente e uma chave protegida carregada no agente. Verificar geração explícita sem substituição de arquivos.
- [X] Conferir credencial expirada/revogada, erro de rede, permissão insuficiente e cancelamento; nenhum desses casos deve executar uma mutação Git automaticamente.
- [X] Habilitar notificações em uma conta e intervalo de 5 minutos. Simular falha e recuperação e conferir avisos sem reload, fetch ou bloqueio da página. Desabilitar e conferir o encerramento das consultas.
- [X] Conferir pt-BR/es/en, Cosmic Dark/Light, teclado, leitura dos erros e estado de carregamento em cada formulário.
- [X] Executar as suítes e conferir cobertura mínima de 95% antes de considerar a milestone validada.

## Referências de implementação dos provedores

- [GitHub: usuário autenticado](https://docs.github.com/en/rest/users/users#get-the-authenticated-user).
- [Azure DevOps: autenticação por token pessoal](https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate?view=azure-devops).
- [Azure DevOps: repositórios da organização](https://learn.microsoft.com/en-us/rest/api/azure/devops/git/repositories/list?view=azure-devops-rest-7.1).
- [GitLab: usuário atual](https://docs.gitlab.com/api/users/).
- [Gitea: autenticação da API](https://docs.gitea.com/development/api-usage/).
- [Bitbucket Cloud: API tokens e autenticação Git/API](https://support.atlassian.com/bitbucket-cloud/docs/using-api-tokens/).
- [Bitbucket Cloud: listagem por workspace](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-repositories/).
- [Bitbucket Data Center: API de repositórios](https://developer.atlassian.com/server/bitbucket/rest/v900/api-group-repository/).
