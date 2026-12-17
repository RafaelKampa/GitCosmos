# Cosmic Button System

Padrão dos botões do GitCosmos, complementar ao Cosmic Dialog System e ao [Cosmic Loading System](cosmic-loading-system.md). As ações primárias comuns preenchidas usam Cosmic Nebula nos temas Cosmic Dark e Cosmic Light. Ações destrutivas e demais ações semânticas preservam suas cores; controles neutros, links, toolbar, Explorer e cabeçalhos de dialogs mantêm sua apresentação contextual.

## Paleta e tokens

| Estado | Laranja 0% | Violeta 50% | Azul 100% |
| --- | --- | --- | --- |
| Normal | `#EA580C` | `#7C3AED` | `#2563EB` |
| Hover | `#C2410C` | `#6D28D9` | `#1D4ED8` |
| Pressed | `#9A3412` | `#5B21B6` | `#1E40AF` |

Gradiente de 110 graus, texto branco `#FFFFFF`, SVG monocromático branco e Cosmic Ring branco. Focus mantém a indicação violeta existente; Disabled mantém as regras anteriores de opacidade e interação. Hover/Pressed não se aplicam a controles desabilitados.

As cores e os gradientes ficam em `src/frontend/src/shared/styles/tokens.css`, nos tokens `--gc-nebula-*`, `--gc-button-primary-background`, `--gc-button-primary-hover-background`, `--gc-button-primary-pressed-background`, `--gc-button-primary-text` e `--gc-button-primary-border`. Não colocar hexadecimais nos componentes. Não substituir o token global `--gc-primary`: ele continua atendendo navegação e outros papéis azuis existentes. O preset PrimeVue altera somente o papel de botão primário; `shared/styles/cosmic-button.css` integra os botões nativos dos dialogs.

### Contraste aprovado

O branco sobre `#EA580C` tem contraste de aproximadamente **3,56:1**. Em 05/12/2026 o usuário confirmou expressamente a manutenção desse laranja, considerando sua pequena proporção nos botões. Isso constitui uma exceção à meta de 4,5:1 para texto pequeno; a pequena área não torna o contraste local maior. Não declarar conformidade de 4,5:1 em todo o gradiente normal. Seus pontos violeta e azul têm aproximadamente 5,70:1 e 5,17:1. Os mínimos dos estados Hover e Pressed são aproximadamente 5,18:1 e 7,31:1. A paleta idêntica mantém esses valores nos dois temas, antes de efeitos de Disabled.

## Componentes e ícones

Botões de remoção nos dialogs usam preenchimento vermelho escuro, texto e ícones brancos nos dois temas: normal `--gc-button-remove-background` (#991B1B), hover #7F1D1D e pressionado #450A0A. As cores ficam nos tokens; a regra compartilhada cobre botões danger preenchidos do PrimeVue e os controles nativos de remoção de repositório/workspace. Foco visível e disabled permanecem; variantes text/outlined/link mantêm sua apresentação.

Usar `CosmicButton` para novas ações compartilhadas, com `cosmic-icon` correspondente à ação, mantendo o texto traduzido:

```vue
<CosmicButton :label="i18n.t('branchPush')" cosmic-icon="push" :loading="busy" @click="push" />
<CosmicButton :label="i18n.t('editCancel')" cosmic-icon="close" severity="secondary" @click="close" />
```

Botões primários preenchidos selecionam automaticamente a versão branca. `severity="danger"` usa conteúdo branco; nos dialogs, o fundo preenchido recebe o vermelho escuro documentado acima. Variantes neutras, `text`, `outlined` e `link` usam a arte colorida original e não recebem o gradiente. Os controles nativos `workspace-danger-action` e `repository-action-confirm.danger-action` nos dialogs também usam vermelho escuro com conteúdo branco; as demais ações `danger-action` mantêm o fundo semântico suave e os ícones coloridos existentes.

Em botões nativos já existentes, usar `CosmicActionIndicator` com `on-primary` somente quando o fundo exigir conteúdo branco:

```vue
<button type="submit" :disabled="busy" :aria-busy="busy">
  <CosmicActionIndicator :loading="busy" icon="save" on-primary />
  {{ i18n.t('editSave') }}
</button>
```

O ícone e o Ring ocupam a mesma área de `--gc-action-icon-size` (20px), alternando ícone → spinner → ícone, inclusive após falha. Não mostrar os dois simultaneamente, mudar o rótulo pelo loading ou adicionar outra margem/reserva. Ações sem arte não devem usar um símbolo sem relação com sua finalidade; solicitar a arte ao usuário. O registro tipado `cosmic-action-icons.ts` resolve variantes `color` e `white`; `CosmicActionIcon` possui a prop `tone`. SVGs decorativos continuam com `alt=""` e `aria-hidden="true"`; o botão mantém seu nome acessível.

### Biblioteca complementar de 72 SVGs

Origem: pacote fornecido pelo usuário `GitCosmos-Cosmic-Icons-72.zip`.

- **47 brancos**, em `shared/assets/icons/actions/white/git-<nome>-cosmic-white.svg`.
- **25 novos coloridos**, em `shared/assets/icons/actions/cosmic-violet/git-<nome>-cosmic-violet.svg`.
- Os SVGs antes distribuídos entre `dialogs`, `git`, `actions` e `white` foram centralizados em `actions/cosmic-violet` e `actions/white`. Cópias idênticas foram unificadas, preservando a arte e as variantes de cor. Imports, glob patterns e referências CSS usam esses caminhos. Não aplicar filtros CSS para converter suas cores e não substituir os cabeçalhos por versões brancas.
- O `chevron-down` branco foi ajustado ao original colorido em `icons/actions/cosmic-violet`: `viewBox="0 0 16 16"`, caminho `m4 6 4 4 4-4`, traço 1,8. Apenas a cor do traço muda para branco. Os outros 71 arquivos mantêm o conteúdo recebido.

As 47 chaves do pacote original são:

```text
abort, add, branch, checkout, cherry-pick, chevron-down, close, commit,
console, continue, copy, delete, discard, drop, edit, error, fast-forward,
fetch, fixup, folder, help, ignore, merge, move, next, orbit, orbit-planet,
previous, pull, pull-request, push, rebase, rebase-edit, remotes, rename,
reset, revert, save, search, settings, squash, stashes, submodules, tags,
upstream-set, upstream-unset, warning
```

As 25 chaves coloridas adicionais são `abort`, `add`, `checkout`, `cherry-pick`, `close`, `continue`, `copy`, `delete`, `discard`, `drop`, `edit`, `fast-forward`, `fixup`, `folder`, `ignore`, `move`, `next`, `previous`, `rename`, `reset`, `revert`, `save`, `squash`, `upstream-set` e `upstream-unset`. Não há pendências da lista de 72 arquivos solicitada.

Em 08/12/2026, o pacote `GitCosmos-Profile-Icons-16.zip` acrescentou oito pares originais: `profile`, `profiles`, `profile-add`, `profile-remove`, `profile-edit`, `profile-check`, `login` e `logout`. O registro passa a oferecer **55 pares**, com **55 arquivos brancos** e os oito novos coloridos em `actions`. Todos os 16 SVGs foram armazenados, inclusive os reservados para uso futuro. Nas configurações, botões de perfil/conta usam ícones com nome acessível e dica traduzida; os dialogs preservam seus rótulos de confirmação.

## Validação e execução

Testes preparados verificam os 55 pares de assets, a geometria do chevron, as cores preservadas, variantes primárias/neutras/semânticas, a alternância com um único Ring e o retorno do ícone após falha. A preferência do projeto continua sendo executar testes manualmente; o build não comprova aprovação nem cobertura. O mínimo permanece 95% de linhas e branches por arquivo, sem novas exclusões.

```powershell
Set-Location 'C:\Repos\GitCosmos\src\frontend'
npm run test:coverage
```

Para executar a versão integrada:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
dotnet run --project .\src\backend\GitCosmos.API
```

Abrir `http://127.0.0.1:5210`. Conferir Dark/Light, texto/ícones brancos, estados Hover/Pressed, foco pelo teclado, Disabled, confirmação destrutiva, ícones coloridos neutros e dimensões durante o loading. A inspeção visual deste incremento ficou pendente porque o navegador local estava indisponível no chat. O desenho, tempos, reduced-motion, escopos, reconciliação, foco e regras Git dos sistemas Loading/Dialog permanecem em vigor.
