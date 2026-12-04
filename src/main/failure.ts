import type { AppErrorCode } from '../../contracts/errors'

export class AppFailure extends Error {
  constructor(readonly code: AppErrorCode, readonly retryable = false) {
    super(code)
  }
}
