import i18next from 'i18next'
import { initReactI18next, useTranslation } from 'react-i18next'
import en from '../../locales/desktop.en-US.json'
import ar from '../../locales/desktop.ar-EG.json'
import type { ShortcutReplacementStatus } from '../shared/model'

export type Message = keyof typeof en.desktop
export const winVStatusLabels = {
  windows:'windowsClipboardHistory', registered:'winVRegistered', unavailable:'unavailable', paused:'winVPaused',
} satisfies Record<ShortcutReplacementStatus,Message>
export const printScreenStatusLabels = {
  ...winVStatusLabels,windows:'windowsPrintScreen',
} satisfies Record<ShortcutReplacementStatus,Message>
export const language = i18next
void language.use(initReactI18next).init({
  resources: { 'en-US': { translation: en }, 'ar-EG': { translation: ar } },
  lng: 'en-US',
  fallbackLng: 'en-US',
  interpolation: { escapeValue: false },
})

export function useText() {
  const { t } = useTranslation()
  return (key: Message, values?: Record<string, string | number>) => t('desktop.' + key, values ?? {})
}

