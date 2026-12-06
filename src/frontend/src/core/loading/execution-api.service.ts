import { ApiBaseService } from '../api/api-base-service';
import type { TranslationKey } from '../i18n/language.store';
export interface ExecutionStatus { id: string; state: 'running' | 'completed' | 'failed' | 'cancelled' }
export class ExecutionApiService {
  private readonly api: ApiBaseService;
  constructor(language: () => string, translate: (key: TranslationKey) => string) { this.api = new ApiBaseService(language, translate); }
  getStatus(id: string, signal?: AbortSignal) { return this.api.get<ExecutionStatus | null>('/api/Execution/GetStatus?id=' + encodeURIComponent(id), signal); }
}
