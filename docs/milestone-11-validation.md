# Validação funcional da distribuição — preview.12/13

Rodada de 16/12/2026, concluída na madrugada de 17/12. Os cenários Git utilizaram somente o workspace **GitCosmos Tests** e **GitCosmosTest1/GitCosmosTest2**. O agente não executou suítes unitárias ou cobertura. Em 17/12/2026, o usuário confirmou a aprovação manual dos testes unitários e da cobertura mínima de 95% após as correções finais. Este relatório não substitui o teste em Windows limpo.

## Resultados confirmados

- Criação de branches em lote, paralelismo 2, referência comum e resolução da referência vazia para branches atuais diferentes. Cada resultado preservou o HEAD de origem. Preparar a revisão não criou branches.
- Criação sem checkout e políticas de alterações locais: manter branch atual, stash/reaplicação com stage preservado e descarte explícito. Arquivos novos também foram exercitados. Stashes anteriores foram preservados.
- Variante com apenas GitCosmosTest1 alterado e GitCosmosTest2 limpo: as três políticas mantiveram checkout independente e conteúdo/stage esperados. Na interface do workspace, radios exclusivos, stash inicialmente marcado, aviso de descarte e exibição condicional foram conferidos; o arquivo temporário da inspeção foi removido.
- Referência ausente, nome duplicado e revisão desatualizada foram recusados antes da mutação. Alteração de conteúdo não rastreado com o mesmo tamanho invalidou a revisão de descarte.
- Criação individual por referência remota e SHA de commit; validações localizadas em pt-BR, es e en.
- Conflito real na reaplicação: resposta parcial, branch criado, stash preservado, SHA informado e conflito disponível para resolução. A limpeza utilizou apenas o arquivo e o stash criados pelo cenário.
- Leituras locais simultâneas às revisões/execuções não produziram o bloqueio indevido anterior. Fetch de inicialização, habilitado somente no workspace de teste, executou uma vez; observação posterior não encontrou repetição. Preferências originais foram restauradas.
- Porta 5210 e 5211 ocupadas por servidores locais próprios: GitCosmos utilizou 5212 sem encerrar os ocupantes. Segunda abertura reativou a instância existente.
- Encerramento pelo header, cancelar/confirmar, fechamento pelo X, liberação da porta, F5 e navegação. A janela pessoal do Chrome permaneceu intacta.
- Instalação interativa por usuário da preview.12, licença aceita com autorização explícita, atalhos Desktop/menu Iniciar, logos e opção **Executar GitCosmos**. A primeira abertura chegou conectada e exibiu Nexus sem Ctrl+F5.
- Instalador recusou atualização enquanto uma instância desktop estava aberta. Atualização silenciosa posterior terminou sem abrir o aplicativo, sem baixar Git e preservando os dados existentes.
- Instalações interativas em inglês e espanhol: textos, logos e ação final corretos. Em inglês, **Run GitCosmos** desmarcado concluiu sem iniciar servidor/janela; em espanhol, **Ejecutar GitCosmos** foi mantido marcado.
- Git compatível detectado: a oferta de instalação do Git não apareceu. Atalhos apontam para `GitCosmos.exe --desktop` e para o ICO instalado.
- Pacote portátil em caminho com espaços e banco/perfil de navegador novos: interface conectada e pronta. O Edge exibiu um aviso próprio de sincronização; suas preferências não foram alteradas. A instância isolada foi encerrada pelo endpoint autenticado do aplicativo.
- Configurações: salvar/descartar no topo e no rodapé; sucesso, descarte e erro no canto superior direito; fechamento automático e manual. O erro usou um rascunho inválido descartado em seguida, sem alterar a identidade Git salva. Cosmic Dark/Light e três idiomas conferidos.
- HTML da raiz/rota interna com `no-store`; janela versionada com o identificador do frontend. Perfil, contas e dados existentes preservados.

Os dois repositórios retornaram para `main`, sem alterações locais; branches e commits de QA permanecem disponíveis para inspeção. Evidências locais estão em `artifacts/m11-acceptance` (ignorado pelo Git), incluindo resultados de branches, conflito, permissão de índice, fetch inicial e logs dos instaladores.

## Correções desta rodada

1. Erro local de acesso ao índice (`Permission denied`) era classificado como autenticação. Agora somente padrões de autenticação SSH/HTTP recebem essa classificação; falhas locais mantêm diagnóstico Git. Reproduzido na preview.12 com bloqueio exclusivo temporário do índice de GitCosmosTest1: HTTP 500 `git_operation_failed`, sem solicitar outra conta; leitura voltou após liberar o arquivo.
2. Select de idioma ampliado para exibir integralmente **Português (BR)**, preservando alinhamento à esquerda.
3. Inspeção individual encontrou radios recebendo largura/padding de campos de texto. Essas regras agora excluem radios; o componente compartilhado usa tamanho fixo de 16 px, alinhamento à esquerda e espaço de 0,3 rem entre controle e texto. O ajuste vale para criação individual e em lote. A preview.13 foi instalada e o diálogo individual conferido visualmente: alinhamento e espaçamento corretos, padrão stash preservado.

Build do backend/projeto de testes e publicação frontend/backend/instalador concluídos. Os novos testes de classificação de permissão foram preparados e compilados, mas **não executados**. A preview.13 é o instalador final desta rodada; inclui as correções de permissão, idioma e radios. ZIP e instalador tiveram os hashes conferidos contra `SHA256SUMS.txt`. Nenhuma release pública foi enviada.

## Pendências preservadas

- `Test-Distribution.ps1` após as últimas correções; testes unitários e cobertura já aprovados manualmente pelo usuário em 17/12/2026.
- Windows limpo/VM sem SDK e cenários do instalador com Git ausente/incompatível, download, cancelamento e falha de rede, adiados pelo usuário. Não remover instalações de Git/navegadores da máquina de trabalho para simular esses casos.
- Falha de abertura sem navegador compatível fica para ambiente isolado/VM; os navegadores pessoais não foram removidos/alterados para simulá-la.
- Aceite final e publicação da versão estável.

Falha real do fetch inicial também validada: diagnóstico exibido, URL/preferências restauradas e nenhuma repetição durante 60 segundos. A inspeção final da preview.13 terminou com ambos os repositórios em `main`, limpos, sem arquivo temporário ou diálogo de mutação aberto. A instalação atualizada ficou disponível para o usuário.
