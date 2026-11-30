import { expect, it } from 'vitest';
import { moveRebaseStep, validRebaseSteps } from './rebase-plan';
import type { RebaseStep } from '../../../core/repositories/models/repository-branch.model';
it('validates retained commits and per-commit reword messages', () => {
  expect(validRebaseSteps([])).toBe(false); expect(validRebaseSteps([{ sha:'a', action:'drop' }])).toBe(false);
  for (const action of ['squash','fixup'] as const) expect(validRebaseSteps([{ sha:'a',action:'drop' },{sha:'b',action}])).toBe(false);
  expect(validRebaseSteps([{sha:'a',action:'reword'}])).toBe(false); expect(validRebaseSteps([{sha:'a',action:'reword',message:' '}])).toBe(false);
  expect(validRebaseSteps([{sha:'a',action:'reword',message:'New message'},{sha:'b',action:'fixup'}])).toBe(true);
});
it('reorders by index without mutating the source and rejects invalid boundaries', () => {
  const steps: RebaseStep[] = [{sha:'a',action:'pick'},{sha:'b',action:'edit'},{sha:'c',action:'drop'}];
  expect(moveRebaseStep(steps,0,2).map(step=>step.sha)).toEqual(['b','c','a']); expect(moveRebaseStep(steps,2,0).map(step=>step.sha)).toEqual(['c','a','b']); expect(steps[0]!.sha).toBe('a');
  for (const [from,to] of [[-1,0],[0,-1],[3,0],[0,3]]) expect(moveRebaseStep(steps,from!,to!)).toEqual(steps);
});
