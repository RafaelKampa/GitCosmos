import type { CustomResponse, ErrorResponse } from '../../shared/models/custom-response.model';
import type { TranslationKey } from '../i18n/language.store';
import { ApiError } from './api-error';
import { gitOperationErrorEvent } from './git-operation-error';
import { profileHeaders,reportAuthentication,completeProfileAttempt } from '../profiles/profile-transport';
import { requestLoading } from '../loading/request-loading';

export class ApiBaseService {
  constructor(private readonly language: () => string, private readonly translate: (key: TranslationKey) => string) {}

  async get<T>(path: string, signal?: AbortSignal, timeoutMilliseconds: number | null = 30_000): Promise<CustomResponse<T>> {
    return this.request<T>(path, {}, signal, timeoutMilliseconds);
  }

  async post<T>(path: string, data: unknown, signal?: AbortSignal, timeoutMilliseconds: number | null = 30_000): Promise<CustomResponse<T>> {
    return this.sendJson<T>('POST', path, data, signal, timeoutMilliseconds);
  }

  async put<T>(path: string, data: unknown, signal?: AbortSignal): Promise<CustomResponse<T>> {
    return this.sendJson<T>('PUT', path, data, signal);
  }

  async delete<T>(path: string, signal?: AbortSignal): Promise<CustomResponse<T>> {
    return this.request<T>(path, { method: 'DELETE' }, signal);
  }

  private async sendJson<T>(method: 'POST' | 'PUT', path: string, data: unknown, signal?: AbortSignal, timeoutMilliseconds: number | null = 30_000): Promise<CustomResponse<T>> {
    return this.request<T>(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }, signal, timeoutMilliseconds);
  }

  private async request<T>(path: string, init: RequestInit, signal?: AbortSignal, timeoutMilliseconds: number | null = 30_000): Promise<CustomResponse<T>> {
    if (signal?.aborted) throw new ApiError(this.translate('cancelled'));
    const timeout = timeoutMilliseconds === null ? undefined : AbortSignal.timeout(timeoutMilliseconds);
    const signals = [signal, timeout].filter((value): value is AbortSignal => value !== undefined);
    const execution = requestLoading(path, init, this.translate);
    let received = false;
    try {
      const response = await fetch(path, {
        ...init,
        headers: { 'Accept-Language': this.language(), ...profileHeaders(path,init.body), ...init.headers, ...(execution?.mutation ? { 'X-GitCosmos-Execution-ID': execution.id } : {}) },
        signal: AbortSignal.any(signals),
      });
      const body = await response.json() as CustomResponse<T> & Partial<ErrorResponse>;
      received = true;
      if (!response.ok || !body.success) {
        const message=body.errors?.join(' ') || this.translate('networkError');
        if(body.errorCode==='git_authentication'||body.errorCode==='git_authentication_partial')reportAuthentication(response,message,body.errorCode.endsWith('_partial'),path,init.body);
        if(body.errorCode==='git_operation_failed') window.dispatchEvent(new CustomEvent(gitOperationErrorEvent,{detail:{message}}));
        throw new ApiError(message,response.status,body.traceId,body.errorCode);
      }
      const result=body.result as {authenticationRequired?:boolean;pushAttempted?:boolean;pushSucceeded?:boolean;warning?:string}|null;
      if(result?.authenticationRequired)reportAuthentication(response,result.warning||this.translate('networkError'),true,path,init.body);
      if(result?.pushAttempted&&!result.pushSucceeded&&!result.authenticationRequired&&result.warning) window.dispatchEvent(new CustomEvent(gitOperationErrorEvent,{detail:{message:result.warning}}));
      completeProfileAttempt(path,init.body);
      return body;
    } catch (error: unknown) {
      if (error instanceof ApiError) throw error;
      if (timeout?.aborted) throw new ApiError(this.translate('timeout'));
      if (signal?.aborted) throw new ApiError(this.translate('cancelled'));
      throw new ApiError(this.translate('networkError'));
    } finally {
      if (received) execution?.finish(); else execution?.uncertain();
    }
  }
}
