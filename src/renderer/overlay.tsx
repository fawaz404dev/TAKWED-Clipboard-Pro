import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type RouteInput } from '../shared/api'
import { readResult, useAction } from './ui'
import { useText } from './i18n'
import { initialCapture } from '../shared/defaults'
import type { CaptureSelection, Preferences } from '../shared/model'

type Point = { x:number; y:number }
type Drag = RouteInput<'capture:region'>['drag']

export function useCaptureSession() {
  return useQuery({queryKey:['capture-session'],queryFn:async () => readResult(await window.takwed.captureSession())})
}

export function Overlay({prefs}:{prefs?:Preferences}) {
  const t = useText()
  const {run,busy} = useAction()
  const session = useCaptureSession()
  const [selection,setSelection] = useState<CaptureSelection | null>(null)
  const start = useRef<{pointer:number;point:Point} | null>(null)
  const last = useRef<Drag>(null)
  const previewTimer = useRef<number | undefined>(undefined)
  const frame = session.data
  const settings = prefs?.captureDefaults ?? initialCapture
  const style = {'--capture-dim':settings.dim,'--capture-border':settings.border} as CSSProperties
  const distance = (a:Point,b:Point) => Math.hypot((b.x-a.x)*innerWidth,(b.y-a.y)*innerHeight)
  const publish = (drag:Drag) => {
    if (frame) void window.takwed.previewRegion({id:frame.id,drag})
  }
  const stopPreview = () => {
    window.clearTimeout(previewTimer.current)
    previewTimer.current = undefined
  }
  useEffect(() => {
    const unsubscribe = window.takwed.onCaptureSelection(setSelection)
    return () => {
      unsubscribe()
      window.clearTimeout(previewTimer.current)
    }
  },[])
  useEffect(() => {
    const events = (event:KeyboardEvent) => {
      if (event.key === 'Escape') void window.takwed.cancelCapture()
      if (event.key === 'Enter' && !event.repeat && frame && !busy) {
        void run(() => window.takwed.confirmRegion({id:frame.id,drag:last.current}))
      }
    }
    window.addEventListener('keydown',events)
    return () => window.removeEventListener('keydown',events)
  },[frame,busy,run])
  const position = (event:{clientX:number;clientY:number}):Point => ({
    x:event.clientX / innerWidth,y:event.clientY / innerHeight,
  })
  const cancelPointer = (pointer:number) => {
    if (start.current?.pointer !== pointer) return
    start.current = null
    last.current = null
    stopPreview()
    publish(null)
  }
  const hint = session.isPending ? 'loading' : !frame ? 'captureDisplayUnavailable' : 'captureHint'
  return <main className="capture-overlay" style={style} aria-busy={busy || session.isPending} onPointerDown={event => {
    if (event.button !== 0 || !frame || busy || start.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const {x,y} = position(event)
    start.current = {pointer:event.pointerId,point:{x:Math.min(1,Math.max(0,x)),y:Math.min(1,Math.max(0,y))}}
    last.current = null
    publish(null)
  }} onPointerMove={event => {
    if (start.current?.pointer !== event.pointerId) return
    const end = position(event)
    last.current = distance(start.current.point,end) >= settings.threshold ? {start:start.current.point,end} : null
    if (previewTimer.current === undefined) {
      previewTimer.current = window.setTimeout(() => {
        previewTimer.current = undefined
        publish(last.current)
      },32)
    }
  }} onPointerUp={event => {
    if (start.current?.pointer !== event.pointerId || !frame || busy) return
    const first = start.current.point
    const end = position(event)
    start.current = null
    stopPreview()
    const drag = distance(first,end) >= settings.threshold ? {start:first,end} : null
    last.current = drag
    publish(drag)
    void run(() => window.takwed.confirmRegion({id:frame.id,drag}))
  }} onPointerCancel={event => cancelPointer(event.pointerId)}
    onLostPointerCapture={event => cancelPointer(event.pointerId)}>
    {frame && <img className="capture-background" src={frame.url} alt="" draggable={false}/>}
    <div className={'capture-dim ' + (selection ? 'selecting' : '')}/>
    {selection && frame && <div className="capture-selection" style={{
      left:selection.box.x*100+'%',top:selection.box.y*100+'%',
      width:selection.box.width*100+'%',height:selection.box.height*100+'%',
    }}/>}
    {selection?.origin && <span className="capture-dimensions" dir="ltr" style={{
      '--selection-x':selection.box.x*100+'%', '--selection-y':selection.box.y*100+'%',
    } as CSSProperties}>{selection.width} × {selection.height}</span>}
    <p className="capture-hint" role="status">{t(hint)}</p>
  </main>
}
