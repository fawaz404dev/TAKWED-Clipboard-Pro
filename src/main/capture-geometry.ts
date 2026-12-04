import type { RouteInput } from '../shared/api'
import type { CaptureBox } from '../shared/model'

export const maxCapturePixels = 48_000_000
export function supportedCapture({width,height}:CaptureBox) {
  return width >= 1 && height >= 1 && width <= 16384 && height <= 16384 && width*height <= maxCapturePixels
}

const right = (box:CaptureBox) => box.x+box.width
const bottom = (box:CaptureBox) => box.y+box.height

export function screenExtent(boxes:CaptureBox[]):CaptureBox {
  const x = Math.min(...boxes.map(box => box.x))
  const y = Math.min(...boxes.map(box => box.y))
  return {x,y,width:Math.max(...boxes.map(right))-x,height:Math.max(...boxes.map(bottom))-y}
}

export function intersect(a:CaptureBox,b:CaptureBox):CaptureBox | null {
  const x=Math.max(a.x,b.x)
  const y=Math.max(a.y,b.y)
  const width=Math.min(right(a),right(b))-x
  const height=Math.min(bottom(a),bottom(b))-y
  return width > 0 && height > 0 ? {x,y,width,height} : null
}

type Drag = NonNullable<RouteInput<'capture:region'>['drag']>

export function selectionBounds(drag:Drag, origin:CaptureBox, desktop:CaptureBox):CaptureBox {
  // Even beyond the originating window, pointer-capture coordinates are in that window's scale.
  const startX=origin.x+drag.start.x*origin.width
  const startY=origin.y+drag.start.y*origin.height
  const endX=origin.x+drag.end.x*origin.width
  const endY=origin.y+drag.end.y*origin.height
  const x=Math.min(right(desktop)-1,Math.max(desktop.x,Math.floor(Math.min(startX,endX))))
  const y=Math.min(bottom(desktop)-1,Math.max(desktop.y,Math.floor(Math.min(startY,endY))))
  return {x,y,
    width:Math.max(1,Math.min(right(desktop),Math.ceil(Math.max(startX,endX)))-x),
    height:Math.max(1,Math.min(bottom(desktop),Math.ceil(Math.max(startY,endY)))-y),
  }
}

export function localBox(box:CaptureBox, display:CaptureBox):CaptureBox {
  return {x:(box.x-display.x)/display.width,y:(box.y-display.y)/display.height,
    width:box.width/display.width,height:box.height/display.height}
}
