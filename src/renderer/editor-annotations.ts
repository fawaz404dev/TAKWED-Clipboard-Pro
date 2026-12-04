import { Canvas, Circle, Control, Ellipse, FabricObject, Path, Point, Polyline, Rect, Textbox, type Transform } from 'fabric'
import type { EditorDefaults } from '../shared/model'

export type Tool = 'selector' | 'pen' | 'highlighter' | 'line' | 'arrow' | 'rectangle' | 'square' | 'circle' | 'ellipse' | 'text'
export type Shape = 'rectangle' | 'square' | 'circle' | 'ellipse' | 'line' | 'arrow'
export type Attributes = {
  color:string; width:number; opacity:number; fill:string; fillOpacity:number; headSize:number; dashed:boolean;
  font:string; size:number; weight:string; stroke:string; strokeWidth:number;
  align:Textbox['textAlign']; direction:'ltr'|'rtl'; spacing:number;
}
type Annotation = FabricObject & { annotation?: Exclude<Tool,'selector'>; arrowSize?:number }
type Box = {left:number;top:number;width:number;height:number}
type Side = -1 | 0 | 1
const minSize = 4
const ink = '#0866D6'

export const shapeTools:ReadonlySet<Tool> = new Set(['rectangle','square','ellipse','circle','line','arrow'])
export const rectTools:ReadonlySet<Tool> = new Set(['rectangle','square','ellipse','circle'])
export const metadata = ['annotation','arrowSize']

export function annotation(object:FabricObject) {
  return (object as Annotation).annotation
}

export function toolDefaults(tool:Exclude<Tool,'selector'>, current:Attributes, defaults:EditorDefaults):Attributes {
  if (tool === 'text') return {...current,...defaults.text,opacity:1,spacing:1.16}
  const style = defaults[tool === 'circle' ? 'ellipse' : tool === 'square' ? 'rectangle' : tool]
  return {...current,...style,fill:'#ffffff',fillOpacity:0,headSize:14,dashed:false}
}

function boundedDelta(delta:number, side:Side, minimum = minSize) {
  return (delta < 0 ? -1 : delta > 0 ? 1 : side || 1) * Math.max(minimum,Math.abs(delta))
}

export function resizeBox(box:Box, sx:Side, sy:Side, pointer:Point, constrain:boolean, minimum=minSize):Box {
  const ax = sx < 0 ? box.left + box.width : box.left
  const ay = sy < 0 ? box.top + box.height : box.top
  let dx = sx ? boundedDelta(pointer.x-ax,sx,minimum) : box.width
  let dy = sy ? boundedDelta(pointer.y-ay,sy,minimum) : box.height
  if (constrain && sx && sy) {
    const ratio = box.width / box.height
    const height = Math.max(minimum,minimum/ratio,(Math.abs(dx)*ratio+Math.abs(dy))/(ratio*ratio+1))
    dx = Math.sign(dx)*height*ratio
    dy = Math.sign(dy)*height
  }
  return {left:Math.min(ax,ax+dx),top:Math.min(ay,ay+dy),width:Math.abs(dx),height:Math.abs(dy)}
}

function updateBox(object:Rect|Ellipse|Circle, box:Box) {
  if (object instanceof Circle) object.set({radius:box.width/2})
  else if (object instanceof Ellipse) object.set({rx:box.width/2,ry:box.height/2})
  else object.set({width:box.width,height:box.height})
  object.set({left:box.left+box.width/2,top:box.top+box.height/2,scaleX:1,scaleY:1})
  object.setCoords()
}

function segmentPoints(a:Point,b:Point,head?:number) {
  if (!head) return [a,b]
  const length = a.distanceFrom(b)
  const size = Math.min(head,length*.55)
  const angle = Math.atan2(b.y-a.y,b.x-a.x)
  const wing = (offset:number) => new Point(b.x-size*Math.cos(angle+offset),b.y-size*Math.sin(angle+offset))
  // A single stroked polyline gives shaft and head one opacity and one width.
  return [a,b,wing(-.52),b,wing(.52)]
}

function endpoints(object:Polyline) {
  return [0,1].map(index => new Point(object.points[index]!).subtract(object.pathOffset)
    .transform(object.calcTransformMatrix())) as [Point,Point]
}

function updateSegment(object:Polyline,a:Point,b:Point) {
  object.set({points:segmentPoints(a,b,(object as Annotation).arrowSize)})
  object.setBoundingBox(true)
  object.setCoords()
}

export class AnnotationCanvas extends Canvas {
  imageBounds?: {width:number;height:number}

  override _renderObjects(context:CanvasRenderingContext2D,objects:FabricObject[]) {
    if (!this.imageBounds) {
      super._renderObjects(context,objects)
      return
    }
    const {width,height}=this.imageBounds
    context.save()
    try {
      context.beginPath()
      context.rect(0,0,width,height)
      context.clip()
      super._renderObjects(context,objects)
    } finally {
      context.restore()
    }
  }

  override _checkTarget(object:FabricObject,pointer:Point) {
    if (!object.visible || !object.evented) return false
    if (this.imageBounds && (pointer.x<0 || pointer.y<0 || pointer.x>this.imageBounds.width || pointer.y>this.imageBounds.height)) return false
    if (object instanceof Polyline) {
      const matrix = object.calcTransformMatrix()
      const tolerance = object.strokeWidth/2 + 5/this.getZoom()
      const points = object.points.map(point => new Point(point).subtract(object.pathOffset).transform(matrix))
      return points.slice(1).some((point,index) => {
        const start = points[index]!
        const dx=point.x-start.x, dy=point.y-start.y
        const length=dx*dx+dy*dy
        const fraction=length ? Math.min(1,Math.max(0,((pointer.x-start.x)*dx+(pointer.y-start.y)*dy)/length)) : 0
        return pointer.distanceFrom(new Point(start.x+dx*fraction,start.y+dy*fraction)) <= tolerance
      })
    }
    if (object instanceof Ellipse || object instanceof Circle) {
      const {x,y}=pointer.subtract(object.getCenterPoint())
      const rx=object.width/2+object.strokeWidth/2+2/this.getZoom()
      const ry=object.height/2+object.strokeWidth/2+2/this.getZoom()
      return (x/rx)**2+(y/ry)**2 <= 1
    }
    return super._checkTarget(object,pointer)
  }
}

const corners:ReadonlyArray<[string,Side,Side,string]> = [
  ['tl',-1,-1,'nwse-resize'],['tr',1,-1,'nesw-resize'],['bl',-1,1,'nesw-resize'],['br',1,1,'nwse-resize'],
  ['ml',-1,0,'ew-resize'],['mr',1,0,'ew-resize'],['mt',0,-1,'ns-resize'],['mb',0,1,'ns-resize'],
]
function handleStyle():Partial<Control> {
  return {
    sizeX:18,sizeY:18,touchSizeX:28,touchSizeY:28,
    render(ctx,x,y,_style,object) {
      ctx.save()
      ctx.fillStyle = object.getActiveControl()?.control === this ? '#d4e8ff' : '#fff'
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.roundRect(x-4.5,y-4.5,9,9,2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    },
  }
}

function boxControls(object:Rect|Ellipse|Circle, fixed:boolean) {
  const starts = new WeakMap<Transform,{box:Box;offset:Point}>()
  return Object.fromEntries(corners.filter(([,x,y]) => !fixed || (x && y)).map(([key,sx,sy,cursorStyle]) => [key,new Control({
    ...handleStyle(),x:sx*.5,y:sy*.5,cursorStyle,actionName:'resize',
    actionHandler(event,transform,x,y) {
      const {width,height,left,top,strokeWidth} = object
      let start=starts.get(transform)
      if (!start) {
        start = {
          box:{left:left-width/2,top:top-height/2,width,height},
          offset:new Point(transform.ex - (left+sx*(width+strokeWidth)/2),transform.ey - (top+sy*(height+strokeWidth)/2)),
        }
        starts.set(transform,start)
      }
      const point=new Point(x-start.offset.x,y-start.offset.y)
      // The hit target is at the outer stroke edge. Subtract the stroke toward the anchor on either side.
      const ax=start.box.left+(sx<0 ? start.box.width : 0)
      const ay=start.box.top+(sy<0 ? start.box.height : 0)
      if (sx) point.x -= Math.sign(point.x-ax)*strokeWidth/2
      if (sy) point.y -= Math.sign(point.y-ay)*strokeWidth/2
      updateBox(object,resizeBox(start.box,sx,sy,point,fixed || !!event.shiftKey))
      return true
    },
  })]))
}

function endpointControls(object:Polyline) {
  const drags = new WeakMap<Transform,{fixed:Point; offset:Point}>()
  return Object.fromEntries([0,1].map(end => [end ? 'br' : 'tl',new Control({
    ...handleStyle(),cursorStyle:'crosshair',actionName:'reshape',
    positionHandler() {
      const point=endpoints(object)[end]!
      return point.transform(object.getViewportTransform())
    },
    actionHandler(_event,transform,x,y) {
      let start=drags.get(transform)
      if (!start) {
        const points=endpoints(object)
        start={fixed:points[1-end]!,offset:new Point(transform.ex,transform.ey).subtract(points[end]!)}
        drags.set(transform,start)
      }
      let next=new Point(x,y).subtract(start.offset)
      if (next.distanceFrom(start.fixed) < minSize) {
        const angle=Math.atan2(next.y-start.fixed.y,next.x-start.fixed.x)
        next=start.fixed.add(new Point(Math.cos(angle)*minSize,Math.sin(angle)*minSize))
      }
      updateSegment(object,end ? start.fixed : next,end ? next : start.fixed)
      return true
    },
  })]))
}

export function configure(object:FabricObject, tool=annotation(object)) {
  (object as Annotation).annotation=tool
  object.set({
    borderColor:ink,borderScaleFactor:1.5,cornerColor:'#fff',cornerStrokeColor:ink,cornerSize:9,
    touchCornerSize:24,minScaleLimit:.02,lockScalingFlip:true,transparentCorners:false,
    hoverCursor:object instanceof Textbox ? 'text' : 'move',
  })
  if (object instanceof Rect || object instanceof Circle || object instanceof Ellipse) {
    object.controls=boxControls(object,tool === 'square' || object instanceof Circle)
  } else if (object instanceof Polyline) {
    object.controls=endpointControls(object)
  } else {
    object.controls=Object.fromEntries(Object.entries(object.controls).filter(([key]) => key !== 'mtr')
      .map(([key,control]) => [key,new Control({...control,...handleStyle()})]))
    if (object instanceof Path) object.set({perPixelTargetFind:true})
  }
  object.setCoords()
}

export function fillColor(color:string,opacity:number) {
  return color + Math.round(opacity*255).toString(16).padStart(2,'0')
}

export function createShape(tool:Shape, properties:Attributes):FabricObject {
  const style = {originX:'center' as const,originY:'center' as const,stroke:properties.color,strokeWidth:properties.width,
    opacity:properties.opacity,fill:fillColor(properties.fill,properties.fillOpacity),strokeUniform:true,objectCaching:false}
  let object:FabricObject
  if (tool === 'circle') object=new Circle({...style,radius:minSize/2})
  else if (tool === 'ellipse') object=new Ellipse({...style,rx:minSize/2,ry:minSize/2})
  else if (tool === 'rectangle' || tool === 'square') object=new Rect({...style,width:minSize,height:minSize})
  else {
    object=new Polyline([new Point(),new Point(minSize,0)],{...style,fill:null,strokeLineCap:'round',strokeLineJoin:'round',
      strokeDashArray:properties.dashed ? [properties.width*3,properties.width*2] : null})
    if (tool === 'arrow') (object as Annotation).arrowSize=properties.headSize
  }
  configure(object,tool)
  return object
}

export function moveDraft(object:FabricObject,a:Point,b:Point,shift:boolean) {
  if (object instanceof Polyline) {
    if (a.distanceFrom(b) < minSize) return false
    updateSegment(object,a,b)
  } else if (object instanceof Rect || object instanceof Ellipse || object instanceof Circle) {
    const key=annotation(object)
    const box=resizeBox({left:a.x,top:a.y,width:1,height:1},1,1,b,shift || key==='square' || key==='circle')
    updateBox(object,box)
  }
  return true
}

export function readStyle(object:FabricObject,previous:Attributes):Attributes {
  const fill=typeof object.fill === 'string' ? object.fill : ''
  const hex=/^#[a-f\d]{6}/i
  const alpha=fill.length === 9 ? parseInt(fill.slice(-2),16)/255 : fill ? 1 : 0
  const common={...previous,color:typeof object.stroke === 'string' && hex.test(object.stroke) ? object.stroke.slice(0,7) : previous.color,
    width:object.strokeWidth,opacity:object.opacity,fill:hex.test(fill) ? fill.slice(0,7) : previous.fill,fillOpacity:alpha,
    headSize:(object as Annotation).arrowSize ?? previous.headSize,dashed:!!object.strokeDashArray}
  if (!(object instanceof Textbox)) return common
  return {...common,color:hex.test(fill) ? fill.slice(0,7) : previous.color,
    font:object.fontFamily,size:object.fontSize,weight:String(object.fontWeight),align:object.textAlign,
    stroke:typeof object.stroke === 'string' ? object.stroke : previous.stroke,strokeWidth:object.strokeWidth,
    direction:object.direction === 'rtl' ? 'rtl' : 'ltr',spacing:object.lineHeight}
}

export function applyStyle(object:FabricObject,key:keyof Attributes,style:Attributes) {
  if (key === 'opacity') object.set('opacity',style.opacity)
  else if (object instanceof Textbox) {
    const textProperties={color:'fill',font:'fontFamily',size:'fontSize',weight:'fontWeight',align:'textAlign',
      stroke:'stroke',strokeWidth:'strokeWidth',direction:'direction',spacing:'lineHeight'} as const
    if (key in textProperties) {
      object.set(textProperties[key as keyof typeof textProperties],style[key])
      object.initDimensions()
    }
  } else if (key === 'color') object.set('stroke',style.color)
  else if (key === 'width') object.set('strokeWidth',style.width)
  else if (key === 'fill' || key === 'fillOpacity') object.set('fill',fillColor(style.fill,style.fillOpacity))
  else if (object instanceof Polyline && key === 'headSize') {
    (object as Annotation).arrowSize=style.headSize
    updateSegment(object,...endpoints(object))
  }
  if (object instanceof Polyline && (key === 'dashed' || key === 'width')) {
    object.set('strokeDashArray',style.dashed ? [style.width*3,style.width*2] : null)
  }
  object.setCoords()
}
