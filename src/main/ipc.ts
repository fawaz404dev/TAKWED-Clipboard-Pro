import { randomUUID } from 'node:crypto'
import { BrowserWindow, ipcMain } from 'electron'
import type { AppError, Result } from '../../contracts/errors'
import type { Route, RouteInput, RouteOutput } from '../shared/api'
import { routes } from '../shared/api'
import type { View } from '../shared/model'

import { AppFailure } from './failure'

export function installHandler<K extends Route>(
  channel: K,
  windowRole: (window: BrowserWindow) => View | undefined,
  allowed: readonly View[],
  handle: (input: RouteInput<K>, window: BrowserWindow) => RouteOutput<K> | Promise<RouteOutput<K>>,
  onFailure: (route:K, failure:AppError) => void,
) {
  ipcMain.handle(channel, async (event, payload: unknown): Promise<Result<RouteOutput<K>>> => {
    try {
      const window = BrowserWindow.fromWebContents(event.sender)
      const role = window && windowRole(window)
      if (!role || !window || !allowed.includes(role) || event.senderFrame !== event.sender.mainFrame ||
          event.senderFrame?.url !== `takwed://app/index.html?view=${role}`) {
        throw new AppFailure('FORBIDDEN')
      }
      const input = routes[channel].safeParse(payload)
      if (!input.success) throw new AppFailure('VALIDATION_FAILED')
      const data = await handle(input.data as RouteInput<K>, window)
      return { ok: true, data }
    } catch (error) {
      const sqlite = error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : ''
      const locked = /^SQLITE_(?:BUSY|LOCKED)(?:_|$)/.test(sqlite)
      const code = error instanceof AppFailure ? error.code : locked ? 'DATABASE_LOCKED'
        : sqlite === 'SQLITE_FULL' ? 'STORAGE_FULL' : 'INTERNAL_ERROR'
      const failure:AppError = {
        code,
        messageKey: `errors.${code}`,
        retryable: locked || (error instanceof AppFailure && error.retryable),
        correlationId: randomUUID(),
      }
      onFailure(channel,failure)
      return { ok:false,error:failure }
    }
  })
}


