import {expect,it} from 'vitest';
import {gitTerminology,translateGitTerminology} from './git-terminology';
const terms=gitTerminology.flatMap<{en:string;pt:string;es:string}>(term=>'plural' in term?[term,term.plural]:[term]);
it.each(terms)('translates $en consistently with the help table',term=>{
 expect(translateGitTerminology(term.en,'pt-BR',true)).toBe(term.pt);
 expect(translateGitTerminology(term.en,'es',true)).toBe(term.es);
 expect(translateGitTerminology(term.en,'en',true)).toBe(term.en);
 expect(translateGitTerminology(term.en,'pt-BR',false)).toBe(term.en);
 expect(translateGitTerminology(term.en.toLowerCase(),'es',true)).toBe(term.es[0]!.toLowerCase()+term.es.slice(1));
 expect(translateGitTerminology(term.en.toUpperCase(),'pt-BR',true)).toBe(term.pt.toUpperCase());
});
it('preserves code, commands, URLs, placeholders, flags and branch paths',()=>{
 const technical='`git merge main` https://host.test/merge {commit} --merge feature/merge merge-base git push origin main';
 expect(translateGitTerminology(technical,'pt-BR',true)).toBe(technical);
 expect(translateGitTerminology('Fetch / Pull / Push / Merge','pt-BR',true)).toBe('Buscar / Atualizar / Enviar / Mesclar');
 expect(translateGitTerminology('Branches, commits, STASHES e Fast-forward only.','pt-BR',true)).toBe('Ramificações, registros, CONJUNTOS DE ALTERAÇÕES GUARDADAS e Somente avanço direto.');
 expect(translateGitTerminology('GitCosmos, GitHub, HEAD e repositoryName','pt-BR',true)).toBe('GitCosmos, GitHub, HEAD e repositoryName');
});
