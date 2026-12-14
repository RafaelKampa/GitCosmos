export const gitTerminology = [
 {en:'Merge',pt:'Mesclar',es:'Fusionar'},
 {en:'Fetch',pt:'Buscar',es:'Obtener'},
 {en:'Pull',pt:'Atualizar',es:'Actualizar'},
 {en:'Pull request',pt:'Solicitação de integração',es:'Solicitud de integración'},
 {en:'Merge request',pt:'Solicitação de integração',es:'Solicitud de integración'},
 {en:'Push',pt:'Enviar',es:'Enviar'},
 {en:'Checkout',pt:'Trocar revisão',es:'Cambiar revisión'},
 {en:'Commit',pt:'Registro',es:'Confirmación',plural:{en:'Commits',pt:'Registros',es:'Confirmaciones'}},
 {en:'Stash',pt:'Alterações guardadas',es:'Cambios guardados',plural:{en:'Stashes',pt:'Conjuntos de alterações guardadas',es:'Conjuntos de cambios guardados'}},
 {en:'Stage',pt:'Preparar',es:'Preparar'},
 {en:'Staged',pt:'Preparados',es:'Preparados'},
 {en:'Unstage',pt:'Despreparar',es:'Retirar preparación'},
 {en:'Unstaged',pt:'Não preparados',es:'No preparados'},
 {en:'Branch',pt:'Ramificação',es:'Rama',plural:{en:'Branches',pt:'Ramificações',es:'Ramas'}},
 {en:'Tag',pt:'Etiqueta',es:'Etiqueta',plural:{en:'Tags',pt:'Etiquetas',es:'Etiquetas'}},
 {en:'Diff',pt:'Diferenças',es:'Diferencias',plural:{en:'Diffs',pt:'Comparações',es:'Comparaciones'}},
 {en:'Rebase',pt:'Reaplicar base',es:'Reaplicar base'},
 {en:'Cherry-pick',pt:'Aplicar registro',es:'Aplicar confirmación'},
 {en:'Revert',pt:'Reverter',es:'Revertir'},
 {en:'Reset',pt:'Redefinir',es:'Restablecer'},
 {en:'Snapshot',pt:'Instantâneo',es:'Instantánea',plural:{en:'Snapshots',pt:'Instantâneos',es:'Instantáneas'}},
 {en:'Blame',pt:'Autoria',es:'Autoría'},
 {en:'Reflog',pt:'Histórico de referências',es:'Historial de referencias'},
 {en:'Squash',pt:'Combinar registros',es:'Combinar confirmaciones'},
 {en:'Fixup',pt:'Combinar sem mensagem',es:'Combinar sin mensaje'},
 {en:'Reword',pt:'Alterar mensagem',es:'Cambiar mensaje'},
 {en:'Pick',pt:'Aplicar',es:'Aplicar'},
 {en:'Drop',pt:'Omitir',es:'Omitir'},
 {en:'Edit',pt:'Editar',es:'Editar'},
 {en:'Fast-forward',pt:'Avanço direto',es:'Avance directo'},
 {en:'Fast-forward only',pt:'Somente avanço direto',es:'Solo avance directo'},
 {en:'Upstream',pt:'Rastreamento',es:'Seguimiento'},
 {en:'Remote',pt:'Remoto',es:'Remoto',plural:{en:'Remotes',pt:'Remotos',es:'Remotos'}},
] as const;

const entries=gitTerminology.flatMap<{en:string;pt:string;es:string}>(term=>'plural' in term?[term,term.plural]:[term]);
const byName=new Map<string,{pt:string;es:string}>(entries.map(term=>[term.en.toLowerCase(),term]));
const names=[...byName.keys()].sort((a,b)=>b.length-a.length).join('|');
const terms=new RegExp(`(?<![\\p{L}\\p{N}_/.@:-])(?:${names})(?![\\p{L}\\p{N}_/@-]|\\.[\\p{L}\\p{N}])`,'giu');
const protectedText=/(`[^`]*`|https?:\/\/\S+|\{[^}]*\}|\bgit\s+(?:merge|fetch|pull|push|checkout|commit|stash|branch|tag|diff|rebase|cherry-pick|revert|reset|log|show|add|status|switch|restore|reflog|blame)\b[^\n]*)/g;

/** Only call for interface copy, never for user data or Git output. */
export function translateGitTerminology(text:string,language:'pt-BR'|'es'|'en',enabled:boolean):string{
 if(!enabled||language==='en')return text;
 return text.split(protectedText).map((part,index)=>index%2?part:part.replace(terms,word=>{
  const translated=byName.get(word.toLowerCase())![language==='pt-BR'?'pt':'es'];
  if(word===word.toUpperCase())return translated.toUpperCase();
  return word[0]===word[0]!.toUpperCase()?translated:translated[0]!.toLowerCase()+translated.slice(1);
 })).join('');
}
