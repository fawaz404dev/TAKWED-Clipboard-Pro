import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, FabricImage, FabricObject, PencilBrush, Point, Textbox } from 'fabric'
import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Circle, Clipboard, CloudUpload, Copy, Download, FileImage, Link,
  Highlighter, Minus, MousePointer2, MoveUpRight, Pen, Printer, RectangleHorizontal, Redo2, Save, Square, Trash2, Type, Undo2 } from 'lucide-react'
import type { Preferences, CaptureSession } from '../shared/model'
import type { RouteInput, UploadResult } from '../shared/api'
import { useCaptureSession } from './overlay'
import { Button, Confirm, Sheet, Titlebar, useAction } from './ui'
import { useText } from './i18n'
import { FilterSelect } from './toolbar'
import {
  AnnotationCanvas, annotation, applyStyle, configure, createShape, fillColor, metadata,
  moveDraft, readStyle, shapeTools, toolDefaults, type Attributes, type Shape, type Tool,
} from './editor-annotations'
import { EditorProperties, UploadComplete } from './editor-controls'

const tools = [
  {key:'selector',icon:MousePointer2},{key:'pen',icon:Pen},{key:'highlighter',icon:Highlighter},
  {key:'line',icon:Minus},{key:'arrow',icon:MoveUpRight},{key:'rectangle',icon:RectangleHorizontal},
  {key:'square',icon:Square},{key:'ellipse',icon:Circle},{key:'circle',icon:Circle},{key:'text',icon:Type},
] as const
type Format = RouteInput<'editor:export'>['format']
type ExportAction = RouteInput<'editor:export'>['action']

export default function Editor({settings}:{settings:Preferences}) {
  const session = useCaptureSession()
  const t = useText()
  if (!session.data) return <div className="workspace"><Titlebar label="editor"/><p className="startup" role="status">
    {t(session.isError ? 'unavailable' : 'loading')}</p></div>
  return <EditorWorkspace key={session.data.id} frame={session.data} settings={settings}/>
}

function EditorWorkspace({frame,settings}:{frame:CaptureSession;settings:Preferences}) {
  const t = useText()
  const actions = useAction()
  const element = useRef<HTMLCanvasElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const original = useRef<HTMLImageElement>(null)
  const canvas = useRef<Canvas | null>(null)
  const gesture = useRef<{start:Point;object:FabricObject;drawn:boolean} | null>(null)
  const pan = useRef<{x:number;y:number;left:number;top:number} | null>(null)
  const editing = useRef(false)
  const operating = useRef(false)
  const fontLoads = useRef(new Map<FabricObject,Promise<void>>())
  const abortExport = useRef(false)
  const history = useRef<string[]>([])
  const cursor = useRef(0)
  const [state,setState] = useState({back:false,forward:false})
  const [active,setActive] = useState<Tool>()
  const [tool,setTool] = useState<Tool>('selector')
  const [format,setFormat] = useState<Format>(settings.exportFormat)
  const [zoom,setZoom] = useState(0)
  const [fit,setFit] = useState(1)
  const scale = zoom || fit
  const visibleScale = useRef(scale)
  visibleScale.current = scale
  const [space,setSpace] = useState(false)
  const [confirm,setConfirm] = useState<'close' | 'upload'>()
  const [outputAction,setOutputAction] = useState<ExportAction>()
  const [printPreview,setPrintPreview] = useState<{image:Blob;url:string}>()
  const [result,setResult] = useState<UploadResult>()
  const [showResult,setShowResult] = useState(false)
  const [imageState,setImageState] = useState<'loading'|'ready'|'failed'>('loading')
  const [textAt,setTextAt] = useState<Point>()
  const [text,setText] = useState('')
  const [attrs,changeAttrs] = useState<Attributes>({
    ...settings.editorDefaults.pen,
    font:settings.locale === 'ar-EG' ? 'Cairo' : 'Inter',
    size:settings.editorDefaults.text.size,weight:settings.editorDefaults.text.weight,
    align:settings.locale === 'ar-EG' ? 'right' : 'left',
    direction:settings.locale === 'ar-EG' ? 'rtl' : 'ltr',stroke:settings.editorDefaults.text.stroke,
    strokeWidth:settings.editorDefaults.text.strokeWidth,fill:'#ffffff',fillOpacity:0,headSize:14,dashed:false,spacing:1.16,
  })
  const [recent,setRecent] = useState<string[]>([])
  const defaultToolStyles = useRef(settings.editorDefaults)
  const sessionStyles = useRef<Partial<Record<Tool,Attributes>>>({})
  const latest = useRef({tool,attrs})
  latest.current = {tool,attrs}
  const locked = Boolean(outputAction || printPreview)
  const selectedTool=active ?? tool

  function syncViewport() {
    const area=viewport.current
    const image=stage.current
    const ready=surface.current
    const target=canvas.current
    if (!area || !image || !ready || !target || !area.clientWidth || !area.clientHeight) return
    const visible=area.getBoundingClientRect()
    const bounds=image.getBoundingClientRect()
    const x=Math.round(bounds.left-visible.left)
    const y=Math.round(bounds.top-visible.top)
    // Leave room for selection controls centered on the image boundary.
    const gutter=15
    const left=Math.max(0,x-gutter)
    const top=Math.max(0,y-gutter)
    const width=Math.max(1,Math.min(area.clientWidth,Math.round(bounds.width)+x+gutter)-left)
    const height=Math.max(1,Math.min(area.clientHeight,Math.round(bounds.height)+y+gutter)-top)
    ready.style.left=left+'px'
    ready.style.top=top+'px'
    if (target.width !== width || target.height !== height) target.setDimensions({width,height})
    const zoom=visibleScale.current
    target.setViewportTransform([zoom,0,0,zoom,x-left,y-top])
    target.calcOffset()
    target.getActiveObject()?.setCoords()
    target.requestRenderAll()
  }

  function updateHistory() {
    setState({back:cursor.current>0,forward:cursor.current<history.current.length-1})
  }
  function checkpoint() {
    const target = canvas.current
    if (!target || editing.current || gesture.current) return
    const json = JSON.stringify(target.toObject(metadata))
    if (json === history.current[cursor.current]) return
    const next = [...history.current.slice(0,cursor.current+1),json]
    let size=json.length
    let oldest=next.length-1
    while (oldest>0 && next.length-oldest<40 && size+next[oldest-1]!.length<=8_000_000) {
      size+=next[--oldest]!.length
    }
    history.current=next.slice(oldest)
    cursor.current=history.current.length-1
    updateHistory()
  }
  async function recover(delta:number) {
    const target = canvas.current
    if (!target || operating.current || editing.current || gesture.current) return
    checkpoint()
    const next = cursor.current + delta
    const snapshot = history.current[next]
    if (!snapshot) return
    editing.current = true
    try {
      target.discardActiveObject()
      await target.loadFromJSON(snapshot,(_data,object) => {if (object instanceof FabricObject) configure(object)})
      target.requestRenderAll()
      setActive(undefined)
      cursor.current = next
      updateHistory()
    } catch {
      actions.notify('errors.EDITOR_EXPORT_FAILED',true)
    } finally {
      editing.current = false
    }
  }

  useEffect(() => {
    if (!element.current) return
    const target = new AnnotationCanvas(element.current,{
      selection:false,enableRetinaScaling:true,preserveObjectStacking:true,stopContextMenu:true,
      renderOnAddRemove:false,uniformScaling:false,selectionKey:null,
    })
    target.imageBounds={width:frame.width,height:frame.height}
    canvas.current = target
    let hovered:string|undefined
    history.current = [JSON.stringify(target.toObject(metadata))]
    const selection = () => {
      const selected = target.getActiveObject()
      setActive(selected ? annotation(selected) : undefined)
      if (selected) changeAttrs(previous => readStyle(selected,previous))
    }
    const done = (object:FabricObject) => {
      target.setActiveObject(object)
      target.isDrawingMode=false
      target.skipTargetFind=false
      latest.current.tool='selector'
      setTool('selector')
      selection()
      checkpoint()
      target.requestRenderAll()
    }
    target.on('selection:created',selection)
    target.on('selection:updated',selection)
    target.on('selection:cleared',selection)
    target.on('object:modified',checkpoint)
    target.on('text:editing:exited',checkpoint)
    target.on('path:created',({path}) => {
      const {tool,attrs}=latest.current
      path.set({stroke:attrs.color,opacity:attrs.opacity})
      configure(path,tool === 'highlighter' ? 'highlighter' : 'pen')
      done(path)
    })
    target.on('mouse:down:before',() => {
      checkpoint()
      if (editing.current || operating.current) target.skipTargetFind=true
    })
    target.on('mouse:down',event => {
      if (editing.current || operating.current || ('button' in event.e && event.e.button!==0)) return
      const {tool,attrs}=latest.current
      if (tool === 'text') {
        setTextAt(event.scenePoint)
        setText('')
      } else if (shapeTools.has(tool)) {
        const object=createShape(tool as Shape,attrs)
        object.set({selectable:false,evented:false})
        gesture.current={start:event.scenePoint,object,drawn:false}
      }
    })
    const update = (point:Point, shift:boolean) => {
      const draft=gesture.current
      if (!draft || (!draft.drawn && draft.start.distanceFrom(point)*target.getZoom()<3)) return
      if (!moveDraft(draft.object,draft.start,point,shift)) return
      if (!draft.drawn) {
        draft.drawn=true
        target.add(draft.object)
      }
      target.requestRenderAll()
    }
    target.on('mouse:move',event => {
      update(event.scenePoint,!!event.e.shiftKey)
      const next=target.getActiveObject()?.getActiveControl()?.key
      if (next !== hovered) {
        hovered=next
        target.requestRenderAll()
      }
    })
    target.on('mouse:up',event => {
      if (gesture.current) {
        update(event.scenePoint,!!event.e.shiftKey)
        const {object,drawn}=gesture.current
        gesture.current=null
        if (drawn) {
          object.set({selectable:true,evented:true})
          object.setCoords()
          done(object)
        }
      }
      target.skipTargetFind=latest.current.tool !== 'selector'
    })
    const cancelGesture=() => {
      const draft=gesture.current
      gesture.current=null
      if (draft?.drawn) target.remove(draft.object)
      target.requestRenderAll()
    }
    window.addEventListener('blur',cancelGesture)
    return () => {
      window.removeEventListener('blur',cancelGesture)
      canvas.current = null
      void target.dispose()
    }
  },[])

  useEffect(() => {
    if (!viewport.current) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const {width,height} = entry.contentRect
      setFit(Math.min(1,Math.max(.04,Math.min((width-2)/frame.width,(height-2)/frame.height))))
      syncViewport()
    })
    observer.observe(viewport.current)
    return () => observer.disconnect()
  },[frame.height,frame.width])

  useLayoutEffect(syncViewport,[scale,frame.height,frame.width])

  useEffect(() => {
    const target = canvas.current
    if (!target) return
    target.isDrawingMode = tool === 'pen' || tool === 'highlighter'
    target.skipTargetFind = tool !== 'selector'
    target.defaultCursor = tool === 'selector' ? 'default' : tool === 'text' ? 'text' : 'crosshair'
    if (target.isDrawingMode) {
      const brush = new PencilBrush(target)
      brush.width = attrs.width
      brush.color = fillColor(attrs.color,attrs.opacity)
      brush.decimate = .75
      target.freeDrawingBrush = brush
    }
  },[tool,attrs.width,attrs.color,attrs.opacity])

  function selectTool(next:Tool) {
    const target=canvas.current
    if (!target || operating.current) return
    checkpoint()
    target.discardActiveObject()
    target.requestRenderAll()
    setActive(undefined)
    setTool(next)
    if (next !== 'selector') changeAttrs(current => sessionStyles.current[next] ?? toolDefaults(next,current,defaultToolStyles.current))
  }

  function attribute<K extends keyof Attributes>(key:K,value:Attributes[K],commit = true) {
    const style={...latest.current.attrs,[key]:value}
    latest.current.attrs=style
    changeAttrs(style)
    const target = canvas.current
    const selected = target?.getActiveObject()
    if (!target || operating.current) return
    if (!selected) {
      if (tool !== 'selector') sessionStyles.current[tool]=style
      return
    }
    if (key === 'font' || key === 'weight') {
      const sample=selected instanceof Textbox ? selected.text : ''
      const loading=document.fonts.load(style.weight+' '+style.size+'px "'+style.font+'"',sample).then(() => {
        if (fontLoads.current.get(selected) !== loading) return
        if (!target.getObjects().includes(selected) || canvas.current !== target) return
        applyStyle(selected,'font',style)
        applyStyle(selected,'weight',style)
        target.requestRenderAll()
        checkpoint()
      },() => actions.notify('errors.EDITOR_EXPORT_FAILED',true)).finally(() => {
        if (fontLoads.current.get(selected) === loading) fontLoads.current.delete(selected)
      })
      fontLoads.current.set(selected,loading)
    } else {
      applyStyle(selected,key,style)
      target.requestRenderAll()
      if (commit) checkpoint()
    }
  }

  async function createText() {
    const target = canvas.current
    if (!target || !textAt || !text.trim() || editing.current) return
    editing.current=true
    try {
      await document.fonts.load(attrs.weight+' '+attrs.size+'px "'+attrs.font+'"',text)
      if (canvas.current !== target) return
      const object = new Textbox(text,{
        originX:'left',originY:'top',left:textAt.x,top:textAt.y,
        width:Math.max(40,Math.min(attrs.size*20,frame.width-textAt.x)),
        fill:attrs.color,fontFamily:attrs.font,fontSize:attrs.size,fontWeight:attrs.weight,paintFirst:'stroke',
        opacity:attrs.opacity,stroke:attrs.stroke,strokeWidth:attrs.strokeWidth,
        textAlign:attrs.align,direction:attrs.direction,lineHeight:attrs.spacing,
      })
      configure(object,'text')
      setTextAt(undefined)
      setTool('selector')
      target.add(object)
      target.setActiveObject(object)
      target.requestRenderAll()
    } catch {
      actions.notify('errors.EDITOR_EXPORT_FAILED',true)
    } finally {
      editing.current=false
      checkpoint()
    }
  }

  function remove() {
    const target = canvas.current
    const selected=target?.getActiveObject()
    if (!target || !selected || operating.current || editing.current) return
    checkpoint()
    target.discardActiveObject()
    target.remove(selected)
    target.requestRenderAll()
    checkpoint()
  }

  async function duplicate() {
    const target=canvas.current
    const selected=target?.getActiveObject()
    if (!target || !selected || editing.current || operating.current) return
    checkpoint()
    editing.current=true
    try {
      const copy=await selected.clone(metadata)
      if (canvas.current !== target) return
      copy.set({left:Math.min(frame.width-1,selected.left+12),top:Math.min(frame.height-1,selected.top+12)})
      configure(copy)
      target.add(copy)
      target.setActiveObject(copy)
      target.requestRenderAll()
    } finally {editing.current=false;checkpoint()}
  }

  function order(command:'front'|'back'|'forward'|'backward') {
    const target = canvas.current
    const selected = target?.getActiveObject()
    if (!target || !selected || operating.current || editing.current) return
    checkpoint()
    if (command === 'front') target.bringObjectToFront(selected)
    else if (command === 'back') target.sendObjectToBack(selected)
    else if (command === 'forward') target.bringObjectForward(selected)
    else target.sendObjectBackwards(selected)
    target.requestRenderAll()
    checkpoint()
  }

  function askClose() {
    if (operating.current) return
    if (printPreview) setPrintPreview(undefined)
    else if (result || cursor.current || canvas.current?.getObjects().length) setConfirm('close')
    else void window.takwed.windowAction('close')
  }
  useEffect(() => window.takwed.onEditorClose(askClose),[result,printPreview])
  useEffect(() => () => {if (printPreview) URL.revokeObjectURL(printPreview.url)},[printPreview])

  async function output(action:ExportAction) {
    const target = canvas.current
    const source = original.current
    if (!target || !source?.complete || !source.naturalWidth || printPreview || operating.current || editing.current || gesture.current) return
    const selected=target.getActiveObject()
    if (selected instanceof Textbox && selected.isEditing) selected.exitEditing()
    checkpoint()
    operating.current=true
    abortExport.current=false
    setOutputAction(action)
    try {
      await Promise.all(fontLoads.current.values())
      if (abortExport.current || canvas.current !== target) return
      const scale = target.getZoom()
      const [, , , , x, y] = target.viewportTransform
      const background=target.backgroundImage
      let out:HTMLCanvasElement
      try {
        target.backgroundImage=new FabricImage(source,{originX:'left',originY:'top',objectCaching:false})
        out=target.toCanvasElement(1/scale,{
          // Avoid flooring exact image dimensions after two floating-point multiplications.
          width:(frame.width+1e-6)*scale,height:(frame.height+1e-6)*scale,
          left:x,top:y,
          filter:object => object instanceof FabricObject && !!annotation(object),
        })
      } finally {
        target.backgroundImage=background
      }
      if (out.width !== frame.width || out.height !== frame.height) throw new Error('Output dimensions changed')
      const image = await new Promise<Blob>((resolve,reject) => out.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image encoding failed')),'image/png'))
      out.width=0
      out.height=0
      if (abortExport.current) return
      if (action === 'print') {
        setPrintPreview({image,url:URL.createObjectURL(image)})
        return
      }
      if (image.size>50_000_000 && action === 'upload') {
        actions.notify('errors.UPLOAD_TOO_LARGE',true)
        return
      }
      const bytes = new Uint8Array(await image.arrayBuffer())
      if (abortExport.current) return
      const response = await actions.run(() => window.takwed.exportImage({id:frame.id,bytes,action,format}))
      if (!response.ok) return
      if (action === 'upload') {
        const upload = response.data
        if (upload === 'cancelled') return
        if (typeof upload !== 'object' || !upload || !upload.page || !upload.uploadId) {
          actions.notify('errors.UPLOAD_LINK_MISSING',true)
          return
        }
        setResult(upload)
        setShowResult(true)
      } else if (response.data === 'done') {
        actions.notify('desktop.' + (action === 'copy' ? 'copied' : action === 'save' || action === 'quick' ? 'saved' : 'done'))
      }
    } catch {
      actions.notify('errors.EDITOR_EXPORT_FAILED',true)
    } finally {
      operating.current=false
      setOutputAction(undefined)
    }
  }

  async function print() {
    if (!printPreview || operating.current) return
    operating.current=true
    abortExport.current=false
    setOutputAction('print')
    try {
      const bytes=new Uint8Array(await printPreview.image.arrayBuffer())
      if (abortExport.current) return
      const response=await actions.run(() => window.takwed.exportImage({id:frame.id,bytes,action:'print',format:'png'}))
      if (response.ok) {
        setPrintPreview(undefined)
        if (response.data === 'done') actions.notify('desktop.done')
      }
    } catch {
      actions.notify('errors.PRINT_FAILED',true)
    } finally {
      operating.current=false
      setOutputAction(undefined)
    }
  }

  function cancelPrint() {
    if (operating.current) {
      abortExport.current=true
      void window.takwed.cancelEditorPrint(frame.id).then(response => {
        if (!response.ok) actions.notify(response.error.messageKey,true)
      }).catch(() => actions.notify('errors.PRINT_FAILED',true))
    }
    setPrintPreview(undefined)
  }

  useEffect(() => {
    const keydown = (event:KeyboardEvent) => {
      if (event.defaultPrevented || confirm || showResult || printPreview || textAt || (event.target instanceof HTMLElement &&
          (/^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName) || event.target.isContentEditable ||
            event.target.getAttribute('role') === 'combobox'))) return
      const target = canvas.current?.getActiveObject()
      if (target instanceof Textbox && target.isEditing) return
      const key=event.key.toLowerCase()
      if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {event.preventDefault();setSpace(true)}
      if (key === 'delete') remove()
      if (key === 'escape') {canvas.current?.discardActiveObject();canvas.current?.requestRenderAll()}
      if (event.ctrlKey && key === 'd') {event.preventDefault();void duplicate()}
      if (event.ctrlKey && key === 'z') {event.preventDefault();void recover(event.shiftKey ? 1 : -1)}
      if (event.ctrlKey && key === 'y') {event.preventDefault();void recover(1)}
    }
    const keyup = (event:KeyboardEvent) => {if(event.code === 'Space')setSpace(false)}
    const blur=()=>{setSpace(false);pan.current=null}
    window.addEventListener('keydown',keydown)
    window.addEventListener('keyup',keyup)
    window.addEventListener('blur',blur)
    return () => {window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur)}
  },[confirm,textAt,showResult,printPreview])

  const exportsDisabled=locked || imageState !== 'ready'
  return <main className="editor-layout">
    <Titlebar label="editor" close={askClose}/>
    <div className="editor-top">
      <div className="actions">
        <Button className="primary" icon={Save} disabled={exportsDisabled} onClick={() => void output('save')}>{t('saveAs')}</Button>
        <Button icon={Clipboard} disabled={exportsDisabled} onClick={() => void output('copy')}>{t('copy')}</Button>
        {settings.quickSave && <Button icon={Download} disabled={exportsDisabled} onClick={() => void output('quick')}>{t('quickSave')}</Button>}
        <Button icon={Printer} disabled={exportsDisabled} onClick={() => void output('print')}>{t('print')}</Button>
        {settings.uploadEnabled && <Button icon={CloudUpload} disabled={exportsDisabled} onClick={() => setConfirm('upload')}>{t('upload')}</Button>}
        {result && <Button icon={Link} disabled={locked} onClick={() => setShowResult(true)}>{t('lastUploadLink')}</Button>}
      </div>
      <div className="actions">
        <Button icon={Undo2} className="directional toolbar-action" disabled={locked || !state.back} aria-label={t('undo')} title={t('undo')} onClick={() => void recover(-1)} />
        <Button icon={Redo2} className="directional toolbar-action" disabled={locked || !state.forward} aria-label={t('redo')} title={t('redo')} onClick={() => void recover(1)} />
        <FilterSelect label={t('format')} value={format} icon={FileImage} disabled={locked} onChange={setFormat}
          options={[{value:'png',label:'PNG'},{value:'jpeg',label:'JPEG'},{value:'webp',label:'WebP'}]}/>
        <span className="editor-dimension" dir="ltr">{frame.width} × {frame.height}</span>
      </div>
    </div>
    <div className="editor-body">
      <div className="editor-tools" role="group" aria-label={t('editor')}>
        {tools.map(({key,icon:Icon}) => <Button key={key} icon={Icon} title={t(key)} aria-label={t(key)}
          data-tool={key} disabled={locked} aria-pressed={key===tool} onClick={() => selectTool(key)}/>)}
        <hr/>
        {([{key:'front',icon:ArrowUpToLine},{key:'forward',icon:ArrowUp},{key:'backward',icon:ArrowDown},{key:'back',icon:ArrowDownToLine}] as const)
          .map(({key,icon}) => <Button key={key} icon={icon} title={t(key)} aria-label={t(key)} disabled={locked || !active} onClick={() => order(key)}/>)}
        <Button icon={Copy} title={t('duplicate')} aria-label={t('duplicate')} disabled={locked || !active} onClick={() => void duplicate()}/>
        <Button icon={Trash2} title={t('delete')} aria-label={t('delete')} disabled={locked || !active} onClick={remove}/>
      </div>
      <div className={'editor-view'+(space ? ' pan-ready' : '')} dir="ltr"
        onPointerDownCapture={event => {
          const area=viewport.current
          if (!area) return
          if (!space && event.button !== 1) {
            if (event.button === 0 && event.target instanceof HTMLCanvasElement) {
              area.focus({preventScroll:true})
              const bounds=stage.current?.getBoundingClientRect()
              if (tool !== 'selector' && bounds && (event.clientX < bounds.left || event.clientX >= bounds.right ||
                event.clientY < bounds.top || event.clientY >= bounds.bottom)) {
                event.preventDefault()
                event.stopPropagation()
              }
            }
            if (event.button === 0 && event.target instanceof HTMLElement && !surface.current?.contains(event.target)) {
              const bounds=area.getBoundingClientRect()
              if (event.clientX-bounds.left < area.clientWidth && event.clientY-bounds.top < area.clientHeight) {
                canvas.current?.discardActiveObject()
                canvas.current?.requestRenderAll()
              }
            }
            return
          }
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget.setPointerCapture(event.pointerId)
          pan.current={x:event.clientX,y:event.clientY,left:area.scrollLeft,top:area.scrollTop}
        }}
        onPointerMove={event => {
          const area=viewport.current
          if (!pan.current || !area) return
          area.scrollLeft=pan.current.left+pan.current.x-event.clientX
          area.scrollTop=pan.current.top+pan.current.y-event.clientY
        }}
        onLostPointerCapture={() => {pan.current=null}}>
        <div className="editor-canvas-area" ref={viewport} tabIndex={0} aria-label={t('editorCanvas')} onScroll={syncViewport}>
          <div className="editor-canvas-stack" ref={stage}
            style={{width:Math.max(1,Math.round(frame.width*scale)),height:Math.max(1,Math.round(frame.height*scale))}}>
            <img ref={original} src={frame.url} alt={t('image')} draggable={false}
              onLoad={() => setImageState('ready')} onError={() => setImageState('failed')}/>
          </div>
        </div>
        <div className="editor-canvas-overlay" ref={surface} onWheel={event => {
          const area=viewport.current
          if (!area) return
          const unit=event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? area.clientHeight : 1
          if (event.shiftKey && !event.deltaX) area.scrollLeft+=event.deltaY*unit
          else area.scrollBy(event.deltaX*unit,event.deltaY*unit)
        }}>
          <canvas ref={element}/>
        </div>
        {imageState !== 'ready' && <p className="editor-image-status" role={imageState === 'failed' ? 'alert' : 'status'}>
          {t(imageState === 'failed' ? 'unavailable' : 'loading')}
        </p>}
      </div>
      <EditorProperties tool={selectedTool} attrs={attrs} zoom={zoom} fit={fit} recent={recent} disabled={locked}
        setZoom={setZoom} edit={attribute} commit={checkpoint} remember={color => setRecent(values => [color,...values.filter(value=>value!==color)].slice(0,8))}/>
    </div>
    {confirm === 'close' && <Confirm title="editorClose" description="editorCloseBody" danger close={() => setConfirm(undefined)}
      action={() => window.takwed.windowAction('close')} />}
    {confirm === 'upload' && <Confirm title="upload" description="uploadPrompt" close={() => setConfirm(undefined)} action={() => {
      setConfirm(undefined)
      void output('upload')
    }}/>}
    {printPreview && <Sheet title="printPreview" description="printPreviewHelp" close={outputAction ? undefined : cancelPrint}>
      <div className="editor-print-page"><img src={printPreview.url} alt={t('printPreview')}/></div>
      {outputAction === 'print' && <p role="status">{t('waitingForPrint')}</p>}
      <div className="dialog-actions">
        <Button onClick={cancelPrint}>{t(outputAction === 'print' ? 'cancelPrintWait' : 'cancel')}</Button>
        <Button className="primary" icon={Printer} disabled={Boolean(outputAction)} onClick={() => void print()}>{t('print')}</Button>
      </div>
    </Sheet>}
    {outputAction === 'upload' && <Sheet title="uploading" description="uploadingInfo">
      <progress className="upload-progress" aria-label={t('uploading')}/>
      <div className="dialog-actions"><Button onClick={() => {
        abortExport.current=true
        void window.takwed.uploadCancel()
      }}>{t('cancel')}</Button></div>
    </Sheet>}
    {showResult && !outputAction && result && <UploadComplete result={result} close={() => setShowResult(false)}
      onCopy={copied => setResult(previous => previous?.uploadId === result.uploadId ? {...previous,copied} : previous)}
      next={() => actions.run(() => window.takwed.newEditorCapture(frame.id))}/>}
    {textAt && <Sheet title="addText" close={() => setTextAt(undefined)}>
      <form className="form" onSubmit={event => {event.preventDefault();void createText()}}>
        <label>{t('text')}<textarea value={text} dir={attrs.direction} onChange={event => setText(event.target.value)} required maxLength={6000} rows={4}/></label>
        <div className="dialog-actions"><Button onClick={() => setTextAt(undefined)}>{t('cancel')}</Button><Button className="primary" type="submit">{t('addText')}</Button></div>
      </form>
    </Sheet>}
  </main>
}

