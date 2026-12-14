# Traduções dos termos Git

Em **Configurações → Preferências de usuário → Traduções**, a opção **Traduzir termos específicos do Git** permite traduzir a terminologia da interface para português ou espanhol. A opção começa desativada. Use **Salvar**, no topo ou no rodapé, para gravar a escolha no banco de dados. Ao usar inglês, os termos permanecem no padrão Git.

O botão de ajuda abre uma tabela com os termos e suas equivalências em português e espanhol, incluindo as formas plurais. O glossário em `src/frontend/src/core/i18n/git-terminology.ts` é a fonte tanto das traduções quanto da tabela.

A preferência altera a apresentação. Identificadores das operações, comandos enviados ao Git, diagnósticos originais, nomes de repositórios e branches, referências, URLs e conteúdo de arquivos permanecem intactos. Depois de salvar a preferência desativada, os termos Git da interface voltam ao inglês sem recarregar a página.

As alterações na página ficam em um rascunho. **Descartar alterações** restaura o último estado salvo. O navegador mantém um cache para inicialização; o banco de dados é a fonte persistente das preferências.
