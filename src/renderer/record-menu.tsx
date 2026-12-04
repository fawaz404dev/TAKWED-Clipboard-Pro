import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useText } from './i18n'
import { Button } from './ui'

export function RecordMenu({children,disabled}: {children:ReactNode;disabled:boolean}) {
  const t=useText()
  const id=useId()
  const [open,setOpen]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  const popover=useRef<HTMLDivElement>(null)
  const last=useRef(false)
  const entries=()=>Array.from(popover.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
  useLayoutEffect(() => {
    if (open) {
      const buttons=entries()
      buttons[last.current ? buttons.length-1 : 0]?.focus({preventScroll:true})
      last.current=false
    }
  },[open])

  function dismiss() {
    popover.current?.hidePopover()
    trigger.current?.focus({preventScroll:true})
  }

  return <>
    <Button ref={trigger} disabled={disabled} icon={MoreHorizontal} aria-label={t('details')} title={t('details')}
      popoverTarget={id} aria-haspopup="menu" aria-expanded={open} onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        event.stopPropagation()
        last.current=event.key==='ArrowUp'
        if (!open) event.currentTarget.click()
      }}/>
    <div id={id} className="record-menu" popover="auto" role="menu" aria-label={t('details')} ref={popover}
      onToggle={event => setOpen(event.newState==='open')} onClickCapture={event => {
        if (event.target instanceof Element && event.target.closest('[role=menuitem]')) dismiss()
      }} onKeyDown={event => {
        if (event.key==='Escape' || event.key==='Tab') {
          if (event.key==='Escape') event.preventDefault()
          event.stopPropagation()
          dismiss()
          return
        }
        if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
        const buttons=entries()
        if (!buttons.length) return
        event.preventDefault()
        event.stopPropagation()
        const current=buttons.findIndex(button => button===document.activeElement)
        const index=event.key==='Home' ? 0 : event.key==='End' ? buttons.length-1
          : (current+(event.key==='ArrowDown' ? 1 : -1)+buttons.length)%buttons.length
        buttons[index]?.focus()
      }}>
      {open && children}
    </div>
  </>
}
