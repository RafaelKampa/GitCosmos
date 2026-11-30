export const gitOperationErrorEvent = 'gitcosmos:git-operation-error';

export interface GitOperationErrorDetail {
  readonly message: string;
}
