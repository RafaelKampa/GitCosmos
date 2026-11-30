export const gitOperationErrorEvent = 'gitcosmos:git-operation-error';

export interface GitOperationErrorDetail {
  readonly message: string;
  readonly operation?: string;
  readonly repository?: string;
  readonly branch?: string;
  readonly exitCode?: number;
}
