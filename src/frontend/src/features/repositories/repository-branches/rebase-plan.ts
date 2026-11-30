import type { RebaseStep } from '../../../core/repositories/models/repository-branch.model';
export function validRebaseSteps(steps: readonly RebaseStep[]): boolean {
  const kept = steps.filter(step => step.action !== 'drop');
  return kept.length > 0 && !['squash', 'fixup'].includes(kept[0]!.action) && steps.every(step => step.action !== 'reword' || !!step.message?.trim());
}
export function moveRebaseStep(steps: readonly RebaseStep[], index: number, target: number): RebaseStep[] {
  const result = [...steps]; if (index < 0 || target < 0 || index >= result.length || target >= result.length) return result;
  const [item] = result.splice(index, 1); result.splice(target, 0, item!); return result;
}
