# Distribuição Windows — v0.1.0

O pacote Windows x64 inclui o runtime .NET 10 e a interface compilada. O usuário final não precisa de Node.js, npm ou do SDK .NET. O Git for Windows **2.38 ou superior** é um requisito separado que o instalador pode oferecer instalar; Git Flow, Git LFS e editores externos são opcionais. Nenhuma credencial, banco de desenvolvimento ou repositório é incluído no pacote.

## Instalar e usar

Execute `GitCosmos-0.1.0-win-x64-setup.exe`. O instalador por usuário usa `%LOCALAPPDATA%\Programs\GitCosmos`, sem exigir administração. Os idiomas do instalador são português do Brasil, espanhol e inglês. O atalho **GitCosmos** inicia o serviço local em segundo plano, sem console, e abre uma janela de aplicativo do Edge ou Chrome, sem abas nem barra de endereço. É necessário ter um desses navegadores instalado; se nenhum estiver disponível ou a abertura falhar, informa o problema e encerra o serviço, em vez de deixar uma API sem janela. O instalador, o executável e os atalhos do Desktop/menu Iniciar usam o ícone próprio do GitCosmos.

Ao concluir a instalação, a opção **Executar GitCosmos** inicia `{app}\GitCosmos.exe --desktop`, na pasta de instalação e como o usuário original. Esse executável inicia o servidor e abre a janela somente após o servidor disponibilizar seu endereço. A ação não abre uma URL diretamente. Desmarcar a opção conclui a instalação sem iniciar o aplicativo; instalações silenciosas também não o iniciam automaticamente.

Antes de abrir a janela, o GitCosmos aguarda o término da inicialização do host e verifica uma resposta HTTP válida de `/api/ApplicationSession/Get`, no endereço efetivamente reservado e com o identificador da própria instância. Somente essa leitura de disponibilidade pode ser repetida durante a inicialização, por até dez segundos; nenhuma operação Git é repetida. Se a verificação falhar, informa o problema e encerra o servidor sem abrir uma janela desconectada. A identificação da janela ignora telas temporárias de boas-vindas do navegador e aguarda uma janela com o título do GitCosmos.

O arquivo `desktop-session.log`, na pasta da sessão, registra códigos de inicialização, abertura, reativação e encerramento. O arquivo `startup-error.log` inclui o tipo da falha e o resultado da verificação de disponibilidade. Esses registros não contêm tokens, contas, respostas da API, títulos de outras janelas ou dados dos repositórios.

O HTML de entrada recebe `Cache-Control: no-store, max-age=0`, tanto na raiz quanto ao recarregar uma rota interna. A janela dedicada abre com `?build=<identificador do frontend>`, derivado do SHA-256 do `index.html` instalado. Esse identificador muda com os assets referenciados pelo build e evita reutilizar um HTML armazenado por versões anteriores que ainda não enviavam esses cabeçalhos. Isso não apaga o perfil do navegador, as preferências, contas, credenciais ou o banco. Uma janela que já estava aberta numa versão anterior pode ser atualizada imediatamente com Ctrl+F5; fechar e abrir pela nova versão também usa o identificador atualizado.

**Fechar a janela do aplicativo encerra também o GitCosmos.** A janela usa uma instância dedicada do Edge/Chrome, com perfil próprio em `Browser`, dentro da pasta da sessão. O backend acompanha a existência da janela nativa e a identidade do processo que criou: quando essa janela é fechada ou o processo termina, o serviço inicia seu encerramento normal e libera a porta. Recarregar a página mantém a mesma janela nativa e não encerra o servidor. Outras janelas pessoais do Edge/Chrome não participam desse ciclo de vida. Uma segunda abertura do mesmo contexto reativa a janela existente, sem criar outra instância do navegador. Não são usados timers de ausência da página, `unload`, `sendBeacon` nem encerramento de processos por porta.

Também é possível usar **Encerrar GitCosmos**, ao lado da engrenagem do header, e confirmar. Aguarde as operações terminarem antes de encerrar, inclusive pelo X da janela. O servidor devolve a confirmação antes de iniciar o encerramento normal; ao parar, solicita também o fechamento normal das janelas pertencentes à instância dedicada, inclusive páginas de ajuda que ela tenha aberto. Operações em andamento podem ser canceladas; comandos já concluídos não são desfeitos. Não há encerramento de processos alheios por PID ou porta, nem encerramento forçado da árvore do navegador. O atalho de encerramento e `GitCosmos.exe --stop` continuam disponíveis como alternativas, inclusive para uma versão anterior ainda aberta durante a atualização.

O perfil dedicado é separado do seu perfil pessoal do navegador e preservado entre execuções. Contas e perfis Git continuam no mesmo banco e suas credenciais no cofre do Windows. Preferências que existiam somente no armazenamento do navegador pessoal, como tema e idioma, podem precisar ser escolhidas uma vez na nova janela; depois ficam no perfil dedicado. Não abra manualmente esse perfil no navegador comum. Abas abertas manualmente no navegador pessoal, fora do atalho, não passam a controlar o encerramento do aplicativo.

A distribuição portátil é o ZIP com o mesmo conteúdo. Extraia-o completamente em uma pasta e execute `GitCosmos.exe --desktop`; não execute de dentro do ZIP. O pacote portátil usa o mesmo diretório de dados por usuário. A API escuta somente em `127.0.0.1`: tenta 5210 e, se ocupada ou reservada, tenta 5211, 5212, até 5309. O socket fica reservado diretamente pelo transporte do servidor, sem uma checagem que libere a porta antes do uso. Se nenhuma estiver disponível, informa a falha e não encerra outros programas.

Ao abrir novamente com o mesmo banco, o processo novo sinaliza a instância existente por um evento local e encerra sua própria inicialização. A instância existente abre seu endereço real; não é necessário confiar na resposta HTTP de outro programa que esteja usando 5210. Contextos com bancos diferentes mantêm sessões distintas. A instalação mantém metadados de sessão em `%LOCALAPPDATA%\GitCosmos\Data\instance.json` (ou na pasta escolhida por `GITCOSMOS_DATA_DIR`); o desenvolvimento utiliza `%LOCALAPPDATA%\GitCosmos\Sessions\<contexto>`. Falhas de inicialização são registradas em `startup-error.log` na pasta da sessão.

O manifesto PWA inclui nome, ícones e exibição standalone. A janela aberta pelo atalho usa o modo aplicativo do navegador; o registro adicional de uma PWA pelo navegador é opcional e não inicia o servidor local por conta própria. Use o atalho do GitCosmos para iniciar o serviço e descobrir a porta correta. Não há service worker nem cache offline de respostas Git, credenciais ou arquivos dos repositórios. [A documentação do Edge](https://learn.microsoft.com/en-us/microsoft-edge/progressive-web-apps/how-to/) descreve a instalação de PWA sem service worker.

## Dados, atualizações e desinstalação

- Dados da distribuição: `%LOCALAPPDATA%\GitCosmos\Data\gitcosmos.db`. A pasta de instalação contém somente arquivos do programa. A escolha de tema/idioma do navegador continua respeitada. Contas, perfis e configurações persistidas ficam no banco; credenciais continuam no Windows Credential Manager e chaves em `~/.ssh`.
- O modo de desenvolvimento mantém seu banco atual em `src/backend/GitCosmos.API/gitcosmos.db`. Não existe importação automática desse banco para a instalação. Para migrar seus dados, encerre ambas as instâncias, faça backup e transfira o banco fechado para a pasta de dados da distribuição; mantenha a mesma conta Windows para acesso ao cofre de credenciais. Não copie um banco SQLite enquanto estiver aberto, nem ignore arquivos WAL ainda pendentes.
- `GITCOSMOS_DATA_DIR`, quando definido pelo usuário antes da inicialização, permite escolher uma pasta de dados absoluta diferente. Não aponta para a pasta de um repositório. O aplicativo não apaga dados existentes nessa pasta. Essa variável também permite validar a distribuição isoladamente.
- Antes de atualizar, espere as operações terminarem e encerre o aplicativo. Execute o novo instalador sobre a instalação existente: o AppId fixo preserva o registro da aplicação. O instalador recusa alterações enquanto a instância desktop está aberta e não força o encerramento. O banco não fica em `{app}` e não é removido na desinstalação. Backups de dados continuam sendo responsabilidade do usuário antes de atualizar; a evolução do esquema usa as migrations existentes.
- Para voltar a uma versão anterior, restaure também um backup compatível do banco. Não execute uma versão antiga sobre um esquema novo sem verificar compatibilidade. Desinstalar não revoga tokens nos provedores, apaga chaves SSH ou exclui repositórios do computador.

## Instalação do Git

O instalador procura um `git.exe` compatível em diretórios absolutos do PATH e nas pastas usuais de instalação, incluindo `%LOCALAPPDATA%\Programs\Git\cmd`. Cada consulta executa apenas `--version`, sem console, com tempo e saída limitados. Encontrando uma versão compatível, não oferece baixar nem substituir o Git. Se a detecção não puder ser concluída, oferece a mesma etapa opcional para o usuário decidir.

Quando necessário, apresenta **Baixar e instalar o Git for Windows**, inicialmente desmarcado. Somente marcar a opção e avançar inicia o download. A URL de uma versão oficial e seu SHA-256 são fixados em `installer/GitDownload.iss`; o download do Inno Setup verifica esse hash antes de executar o arquivo. Não há resolução dinâmica de uma URL `latest`, uso de winget ou download em instalações silenciosas. Para atualizar a versão oferecida, revise URL e hash juntos nos metadados da [release oficial do Git for Windows](https://github.com/git-for-windows/git/releases).

Após o download, o assistente independente do Git abre de forma visível, sugerindo instalação por usuário em `%LOCALAPPDATA%\Programs\Git`. O usuário revisa e confirma as opções no próprio instalador do Git. O GitCosmos aguarda o término e verifica novamente a compatibilidade; o Git permanece independente e não é removido ao desinstalar o GitCosmos. A opção não define contas Git, altera repositórios ou copia credenciais.

Sem internet, cancelando ou se a integridade/instalação falhar, a etapa permite tentar novamente por nova ação explícita ou desmarcar a opção e concluir somente o GitCosmos. As operações Git ficam indisponíveis até instalar/selecionar uma versão válida. Instalações em caminhos personalizados fora da descoberta automática podem ser selecionadas manualmente nas configurações. A oferta não baixa nem instala o Git durante o build do GitCosmos.

Em **Configurações → Instalação do Git**, consulte o executável ativo, escolha uma instalação detectada ou informe o caminho absoluto de `git.exe`. Deixe vazio para detecção automática em diretórios absolutos do PATH e pastas usuais do Git for Windows. Diretório atual e caminhos relativos não são usados para descobrir executáveis.

Use **Validar instalação** antes de **Salvar instalação do Git**. A versão é consultada por `git --version`, com tempo e saída limitados. A seleção é persistida separadamente no SQLite e passa a valer ao reiniciar; todos os executores usam a mesma seleção durante uma sessão. Um caminho explicitamente salvo que desapareceu não é substituído silenciosamente pelo Git global. A tela de seleção permanece disponível mesmo sem um Git funcional, para reparar a configuração.

## Gerar os artefatos

Os recursos de ícone são derivados do favicon PNG original por `scripts/New-AppIcons.ps1`, preservando o original. O ICO inclui tamanhos de 16 a 256 pixels e o manifesto usa PNGs de 192 e 512 pixels. O pacote inclui o ICO; o executável tem recurso de ícone e subsistema Windows GUI. A execução pelo código continua com console para desenvolvimento. Se usar o Vite separado e a API escolher outra porta, configure `GITCOSMOS_API_URL` com o endereço real antes de iniciar o Vite; a interface integrada servida pela API usa a própria origem automaticamente.

As telas inicial e final do instalador exibem o símbolo e o nome GitCosmos em um painel preto, conforme a referência visual aprovada. `scripts/New-InstallerArtwork.ps1` gera `installer/WizardImage.bmp` e `WizardSmallImage.bmp` a partir dos PNGs originais, sem alterar os arquivos da marca. O Publish regenera esses recursos antes de compilar o instalador.

O ambiente de build exige os pré-requisitos do README e o compilador oficial [Inno Setup](https://jrsoftware.org/inno-setup/downloads). O build self-contained segue a [documentação .NET](https://learn.microsoft.com/en-us/dotnet/core/deploying/). O Git não é redistribuído dentro do pacote.

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Publish.ps1 -Version '0.1.0' -InnoSetupCompiler 'C:\Program Files (x86)\Inno Setup 6\ISCC.exe'
```

Para gerar somente o ZIP, use `-SkipInstaller`. O script recompila a interface, limpa somente o wwwroot gerado, publica Windows x64 self-contained sem trimming, reúne inventário e licenças de dependências/runtime, gera manifesto de arquivos e SHA-256 e, quando solicitado, compila o instalador. A saída fica em `artifacts/releases/<versão>`. Uma saída já existente não é sobrescrita automaticamente; um lock impede dois empacotamentos simultâneos. Não há execução de testes, instalação, tag, push ou publicação implícita nesse script. O manifesto verifica integridade dos artefatos; hashes não substituem assinatura de código ou autenticidade da origem. O instalador não tem assinatura de código configurada.

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Verify-Package.ps1 -PackageDirectory '.\artifacts\releases\0.1.0\GitCosmos'
.\scripts\Test-Distribution.ps1
```

O workflow manual **Prepare Windows release** executa os testes/coverage da CI e prepara os artefatos. Sua opção de release cria somente um **rascunho**, no ambiente `release`; configure revisores nesse ambiente antes de usá-lo. A publicação pública e a tag final dependem da revisão do mantenedor. Nenhuma release pública é criada ao implementar esta milestone.

## Aceite manual final

Os itens já aprovados abaixo registram os resultados informados pelo usuário antes das mudanças de encerramento, portas automáticas e janela de aplicativo. Os novos cenários estão separados ao final e precisam de validação na prévia atualizada.

- [x] Rodar `scripts/Test.ps1` e confirmar cobertura mínima de 95% após as mudanças de distribuição.
- [x] Gerar ZIP e instalador e verificar os hashes com `Verify-Package.ps1` e `Test-Distribution.ps1`.
- [ ] Instalar em Windows x64 limpo, sem SDK .NET/Node, com Git compatível; abrir pelo atalho, usar a UI e encerrar pelo atalho de encerramento.
- [x] Abrir uma segunda vez: reutilizar a instância sem subir outra API. Tentar atualizar com ela aberta: instalador deve pedir o encerramento.
- [x] Simular Git ausente/incompatível e selecionar um Git válido nas configurações; reiniciar e conferir todos os comandos usando a instalação escolhida.
- [x] Testar atualização com dados de teste, conferir workspaces/perfis/configurações preservados e restauração de um backup compatível.
- [x] Desinstalar e conferir que dados, credenciais e repositórios continuam presentes. Reinstalar e conferir os mesmos dados.
- [x] Testar porta 5210 ocupada por outra aplicação; não deve haver encerramento de processos alheios nem acesso por interface de rede externa.
- [x] Conferir instalador/atalhos e UI em pt-BR, es e en, Cosmic Dark/Light e execução do pacote em caminho com espaços.
- [x] Revisar licença, avisos de terceiros, notas da versão, hashes e eventuais alertas de instalador sem assinatura.
- [x] Reexecutar testes unitários e confirmar cobertura mínima de 95% após as correções finais. Aprovação manual confirmada pelo usuário em 17/12/2026.
- [ ] Reexecutar `Test-Distribution.ps1` após as últimas mudanças da distribuição.
- [x] Ocupar 5210 e 5211, abrir a distribuição e conferir a janela de aplicativo usando 5212; abrir novamente e conferir somente um servidor para o mesmo banco e a mesma porta.
- [x] Encerrar pelo ícone do header: cancelar primeiro, confirmar depois, conferir o fechamento normal da janela dedicada, o fim do servidor e a liberação da porta; abrir novamente com os dados preservados.
- [x] Conferir console oculto, ícones do instalador/executável/atalhos/Desktop/menu Iniciar e janela sem abas/barra de endereço, preservando os dados anteriores.
- [x] Nas configurações, salvar e descartar pelos botões do topo e rodapé e conferir snackbars no canto superior direito; provocar erro de validação ao salvar sem anunciar sucesso. Conferir seleção do Git, os três idiomas e fechamento automático/manual das mensagens.
- [x] Fechar pelo X da janela dedicada e conferir servidor encerrado e porta liberada; reabrir e conferir os dados. Recarregar com F5 e navegar entre páginas não deve encerrar o serviço. Abrir novamente deve apenas reativar a janela existente.
- [ ] Manter uma janela pessoal do Edge/Chrome aberta durante o teste do X: ela deve permanecer intacta e seu fechamento não deve encerrar o GitCosmos. Se o navegador dedicado falhar ao iniciar, o serviço não deve permanecer aberto sem janela.
- [ ] Concluir a instalação com **Executar GitCosmos** marcado e conferir servidor e janela ativos, inclusive com 5210 ocupada; repetir desmarcado e conferir que nenhum deles é iniciado. Conferir o texto correspondente nos três idiomas do instalador.
- [x] Concluir instalação interativa com execução marcada (pt-BR/es) e desmarcada (en), conferindo os textos finais nos três idiomas. Com a opção desmarcada, nenhum processo GitCosmos foi iniciado. Portas alternativas foram validadas separadamente pelo executável.
- [x] Validar primeira abertura após instalar e, separadamente, pacote com perfil dedicado de navegador novo: interface conectada sem precisar reabrir; aviso inicial do Edge não encerrou o servidor. Fechamento pelo X validado na janela normal do aplicativo.
- [x] Em Windows com Git 2.38 ou superior no PATH ou pasta usual, conferir que a etapa de baixar o Git não aparece e que nenhuma instalação existente é substituída.
- [ ] Em Windows/VM sem Git ou com versão antiga, conferir a oferta inicialmente desmarcada. Marcar e avançar, acompanhar o download e o assistente oficial do Git, concluir e abrir o GitCosmos com o Git detectado. Não remover o Git da máquina de trabalho para simular este cenário.
- [ ] Repetir recusando a oferta, cancelando o download e cancelando o instalador do Git. Conferir que é possível desmarcar a opção e concluir somente o GitCosmos. Simular indisponibilidade de rede e conferir erro e tentativa novamente apenas por escolha explícita.
- [ ] Conferir painel com símbolo e nome GitCosmos nas telas inicial/final, textos da oferta nos três idiomas e execução silenciosa sem download/instalação do Git. Executar `Test-Distribution.ps1`, que inclui os casos simulados de detecção e os contratos de hash/origem oficial, sem instalar Git.
- [x] Conferir logos e textos finais em pt-BR/en/es e atualização silenciosa sem download nem abertura automática. Textos da oferta de Git ausente permanecem no cenário adiado de VM.
- [x] Conferir **Preferências de Idioma** nas configurações, com idioma e select alinhados à esquerda, ajuda ao lado do título e explicação próxima ao checkbox, em Cosmic Dark/Light e nos três idiomas.
- [ ] Atualizar sobre uma instalação com frontend em cache e abrir pelo atalho: conferir Nexus e Preferências de Idioma sem Ctrl+F5. Conferir que o endereço inicial recebe `?build=...`, que preferências/contas permanecem e que F5 numa rota interna continua carregando a versão atual.
- [ ] Aprovar e publicar a release v0.1.0 depois de concluir as validações anteriores.

Resultados e limites da rodada funcional da preview.12: [relatório de validação](milestone-11-validation.md). Itens compostos permanecem abertos quando alguma variante não foi exercitada; aprovações históricas de suítes não comprovam cobertura das correções posteriores.
