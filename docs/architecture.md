# Arquitetura da v0.1.0

```mermaid
flowchart LR
    User["Janela de aplicativo: Vue 3 / PrimeVue"] -->|"HTTP + SignalR · loopback:5210–5309"| API["ASP.NET Core API"]
    API --> Services["Application: Services → Use Cases"]
    Services --> Contracts["Contratos de repositórios / Git"]
    Contracts --> EF["Infrastructure: EF Core / SQLite"]
    Contracts --> CLI["Git CLI: executável selecionado"]
    Contracts --> Vault["Windows Credential Manager / SSH"]
    EF --> Data["Dados por usuário fora da instalação"]
    CLI --> Repos["Repositórios independentes no computador"]
```

Domain contém entidades e contratos de persistência do domínio. Application define casos de uso, validações, envelopes, contratos de Git e serviços. Infrastructure implementa persistência, Git e integração com arquivos/ferramentas. API compõe as dependências, controllers, middlewares e serviços de operação. O frontend agrupa estado/transporte em `core`, páginas/componentes de domínio em `features` e componentes/tokens em `shared`.

O transporte Kestrel reserva a primeira porta loopback disponível na faixa configurada. A sessão local, identificada pelo banco, publica o endereço real e permite reativação/encerramento por eventos nomeados; uma segunda abertura não confia em respostas de um aplicativo alheio na porta padrão. O header solicita encerramento via Controller → Service → UseCase → contrato de ciclo de vida, implementado na API. Essa operação não depende de persistência: usa uma identidade e um token efêmeros, verifica origem/conexão local e inicia o encerramento normal somente depois de concluir a resposta HTTP. Nenhum token de controle é gravado no banco ou no navegador.

ManagedAppWindow controla somente a janela nativa e o processo de navegador que iniciou para o GitCosmos, com perfil dedicado e modo de segundo plano desativado. O fechamento da janela ou término desse processo solicita StopApplication; uma recarga do documento não muda o HWND observado. O encerramento do host envia WM_CLOSE apenas às janelas do processo dedicado, sem kill, e inclui eventuais páginas de ajuda abertas por essa instância. A reativação de sessão traz a janela capturada para frente, sem iniciar outro navegador. A identificação da sessão continua baseada no banco, separada dos perfis pessoais do Edge/Chrome.

A primeira abertura passa por ReadyApplicationWindow: aguarda `StartAsync`, confirma uma resposta HTTP de ApplicationSession com o identificador da própria instância e só então abre a janela. A repetição é limitada a leituras de disponibilidade, com limite global de dez segundos e cancelamento ligado ao encerramento do host. O monitor nativo captura apenas janelas do processo dedicado com título GitCosmos; telas de primeira execução do navegador não passam a representar a janela principal do aplicativo. Logs locais usam códigos de ciclo de vida, sem payloads HTTP ou credenciais.

```mermaid
sequenceDiagram
    participant UI as Interface
    participant API as Controller / Service / UseCase
    participant Lock as Lock por Git common directory
    participant Git as Git CLI
    UI->>API: Revisar solicitação e contexto
    API->>Git: Ler estado, referências e configuração
    API-->>UI: Plano + token do estado e das opções
    UI->>API: Executar plano revisado
    API->>Lock: Serializar mutação do repositório
    API->>Git: Revalidar estado e executar uma vez
    API-->>UI: Resultado ou diagnóstico / estado incerto
```

Lotes preservam a independência dos repositórios, limitam concorrência e não implementam rollback distribuído. O backend mantém histórico operacional sem credenciais e oferece diagnósticos transitórios redigidos. Não repete uma mutação por perda de resposta. O frontend usa Cosmic Loading, cancela leituras e descarta resultados de contextos anteriores.

A distribuição contém frontend e runtime .NET. O instalador por usuário mantém executáveis separados do banco e dos segredos; o modo de desenvolvimento conserva seus caminhos existentes. O Git é selecionado e validado separadamente, e sua mudança requer reinício. A API usa loopback fixo, valida a origem das chamadas de navegador e preserva os serviços locais de autenticação já existentes. Não existe backend hospedado, servidor central ou sincronização de dados GitCosmos entre máquinas.
