import { useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type RefObject, type SelectHTMLAttributes } from 'react'
import { Check, ChevronDown, Search, X, type LucideIcon } from 'lucide-react'
import { useText } from './i18n'

type SearchProps = Pick<InputHTMLAttributes<HTMLInputElement>,'autoFocus'|'disabled'|'maxLength'|'onKeyDown'> & {
  label:string; placeholder?:string; value:string; onChange:(value:string)=>void; clearLabel?:string
  inputRef?:RefObject<HTMLInputElement | null>; className?:string
}

export function SearchField({label,placeholder,value,onChange,clearLabel,inputRef,className='',...props}:SearchProps) {
  const t=useText()
  const local=useRef<HTMLInputElement>(null)
  const input=inputRef ?? local
  const clear=clearLabel ?? t('clearSearch')
  return <div className={`toolbar-search ${className}`} data-disabled={props.disabled || undefined}>
    <Search className="toolbar-search-icon" aria-hidden="true"/>
    <input {...props} type="search" ref={input} aria-label={label} placeholder={placeholder ?? label}
      dir={value ? 'auto' : undefined} value={value} onChange={event => onChange(event.currentTarget.value)}/>
    {value && <button className="toolbar-clear" type="button" disabled={props.disabled} title={clear}
      aria-label={clear} onClick={() => {onChange('');input.current?.focus()}}>
      <X aria-hidden="true"/>
    </button>}
  </div>
}

export function NativeSelect({children,...props}:SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="toolbar-native-select" dir={props.dir}>
    <select {...props}>{children}</select>
    <ChevronDown aria-hidden="true"/>
  </span>
}

export type FilterOption<T extends string> = {value:T;label:string;icon?:LucideIcon;searchLabel?:string}

export function FilterSelect<T extends string>({label,value,options,icon:Icon,active,disabled,onChange}:{
  label:string;value:T;options:ReadonlyArray<FilterOption<T>>;icon:LucideIcon;active?:boolean;disabled?:boolean
  onChange:(value:T)=>void
}) {
  const id=useId()
  const trigger=useRef<HTMLButtonElement>(null)
  const menu=useRef<HTMLDivElement>(null)
  const typeAhead=useRef({text:'',until:0})
  const [open,setOpen]=useState(false)
  const [highlight,setHighlight]=useState<number>()
  const selected=options.findIndex(option => option.value === value)
  const current=options[selected]
  const index=highlight === undefined || highlight >= options.length ? Math.max(0,selected) : highlight
  const optionId=(position:number) => `${id}-option-${position}`

  useLayoutEffect(() => {
    const list=menu.current
    if (!open || !list) return
    const option=list.children.item(index)
    if (!(option instanceof HTMLElement)) return
    const offset=option.offsetTop
    if (offset < list.scrollTop) list.scrollTop=offset
    else if (offset+option.offsetHeight > list.scrollTop+list.clientHeight) {
      list.scrollTop=offset+option.offsetHeight-list.clientHeight
    }
  },[index,open])

  function choose(position:number) {
    const option=options[position]
    if (!option) return
    menu.current?.hidePopover()
    trigger.current?.focus({preventScroll:true})
    if (option.value !== value) onChange(option.value)
  }

  function keys(event:KeyboardEvent<HTMLButtonElement>) {
    if (event.nativeEvent.isComposing) return
    const shown=menu.current?.matches(':popover-open')
    const navigation=['ArrowUp','ArrowDown','Home','End'].includes(event.key)
    if (shown && (event.key === 'Escape' || event.key === 'Tab')) {
      if (event.key === 'Escape') {event.preventDefault();event.stopPropagation()}
      menu.current?.hidePopover()
      return
    }
    if (shown && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      choose(index)
      return
    }
    if (navigation) {
      event.preventDefault()
      if (!shown) event.currentTarget.click()
      const next=event.key === 'Home' ? 0 : event.key === 'End' ? options.length-1
        : shown ? (index+(event.key === 'ArrowDown' ? 1 : -1)+options.length)%options.length : undefined
      setHighlight(next)
      return
    }
    if (event.key.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    const now=performance.now()
    const key=event.key.toLocaleLowerCase()
    const text=now < typeAhead.current.until ? typeAhead.current.text+key : key
    const prefix=[...text].every(character => character === key) ? key : text
    const start=shown && prefix.length === 1 ? index+1 : 0
    for (let step=0;step<options.length;step++) {
      const position=(start+step)%options.length
      const option=options[position]!
      if ((option.searchLabel ?? option.label).toLocaleLowerCase().startsWith(prefix)) {
        if (!shown) event.currentTarget.click()
        setHighlight(position)
        break
      }
    }
    typeAhead.current={text,until:now+650}
  }

  return <div className="toolbar-filter">
    <button ref={trigger} type="button" className="toolbar-filter-trigger" role="combobox" disabled={disabled || !options.length}
      aria-label={label} aria-description={current?.label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
      aria-activedescendant={open && options.length ? optionId(index) : undefined} data-active={active || undefined}
      popoverTarget={id} title={current?.label ?? label} onKeyDown={keys} onBlur={() => menu.current?.hidePopover()} onClick={() => {
        typeAhead.current={text:'',until:0}
        setHighlight(undefined)
      }}>
      <Icon className="toolbar-filter-icon" aria-hidden="true"/>
      <bdi>{current?.label ?? label}</bdi>
      <ChevronDown className="toolbar-chevron" aria-hidden="true"/>
    </button>
    <div ref={menu} id={id} popover="auto" role="listbox" aria-label={label} className="toolbar-options"
      onToggle={event => setOpen(event.newState === 'open')}>
      {options.map(({value:option,label,icon:OptionIcon},position) =>
        <div key={option} id={optionId(position)} role="option" aria-selected={value === option}
          className="toolbar-option" data-highlighted={index === position || undefined}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(position)}>
          {OptionIcon && <OptionIcon aria-hidden="true"/>}
          <span className="toolbar-option-text"><bdi>{label}</bdi></span>
          {value === option && <Check className="toolbar-option-check" aria-hidden="true"/>}
        </div>)}
    </div>
  </div>
}
