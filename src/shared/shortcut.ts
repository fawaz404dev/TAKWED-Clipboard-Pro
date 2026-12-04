const modifiers = ['Control', 'Alt', 'Shift'] as const
const aliases = new Map([
  ['ctrl','Control'], ['control','Control'], ['commandorcontrol','Control'], ['cmdorctrl','Control'],
  ['alt','Alt'], ['shift','Shift'],
])
const reserved = /^(?:(?:win(?:dows)?|meta|super|command|cmd)\+|(?:.*\+)?(?:Escape|Tab|Delete|PrintScreen|Backspace|F12)$)/i
const editing = new Set(['Control+A','Control+C','Control+V','Control+X','Control+Y','Control+Z',
  'Control+K','Control+Shift+V','Control+Shift+Z','Control+Shift+Insert','Shift+Insert','Shift+Delete'])

export type ShortcutError = 'HOTKEY_INVALID' | 'HOTKEY_RESERVED' | 'HOTKEY_EDITING'

export function parseShortcut(value: string): { accelerator: string } | { error: ShortcutError } {
  const parts = value.trim().split('+').map(part => part.trim())
  if (parts.some(part => /^(?:win(?:dows)?|meta|super|command|cmd)$/i.test(part)) || reserved.test(parts.join('+'))) {
    return { error:'HOTKEY_RESERVED' }
  }
  const key = parts.pop()
  const selected = parts.map(part => aliases.get(part.toLowerCase()))
  if (!key || selected.some(part => !part) || new Set(selected).size !== selected.length) {
    return { error:'HOTKEY_INVALID' }
  }
  const accelerator = [...modifiers.filter(part => selected.includes(part)), /^space$/i.test(key) ? 'Space' : key.toUpperCase()].join('+')
  if (editing.has(accelerator)) return { error:'HOTKEY_EDITING' }
  if (selected.length < 2 || !/^(?:[A-Z0-9]|Space|F(?:[1-9]|1[0-9]|2[0-4]))$/i.test(key)) return { error:'HOTKEY_INVALID' }
  return { accelerator }
}

export function keyShortcut(event: Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'altKey'|'shiftKey'|'metaKey'|'getModifierState'>) {
  if (['Control','Alt','AltGraph','Shift','Meta','OS'].includes(event.key) || event.getModifierState('AltGraph')) return null
  if (event.code.startsWith('Numpad')) return {error:'HOTKEY_INVALID'} as const
  const physical = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(event.code)
  const key = event.key === ' ' ? 'Space'
    : /^[a-z0-9]$/i.test(event.key) ? event.key : physical?.[1] ?? physical?.[2] ?? event.key
  return parseShortcut([
    ...(event.metaKey ? ['Meta'] : []),
    ...(event.ctrlKey ? ['Control'] : []),
    ...(event.altKey ? ['Alt'] : []),
    ...(event.shiftKey ? ['Shift'] : []),
    key,
  ].join('+'))
}
