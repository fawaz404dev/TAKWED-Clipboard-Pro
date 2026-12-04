import config from '../../config/default-settings.json'
import brand from '../../config/brand-tokens.json'
import type { CaptureDefaults, EditorDefaults } from './model'

const style = config.editor.toolDefaults
export const initialEditor: EditorDefaults = {
  pen: style.pen,
  arrow: {color:style.arrow.color,width:style.arrow.width,opacity:1},
  line: {color:style.line.color,width:style.line.width,opacity:1},
  rectangle: {color:style.rectangle.stroke,width:style.rectangle.strokeWidth,opacity:1},
  ellipse: {color:style.ellipse.stroke,width:style.ellipse.strokeWidth,opacity:1},
  highlighter: style.highlighter,
  text: {color:style.text.color,size:style.text.fontSize,weight:'600',stroke:style.textStroke.color,strokeWidth:0},
}
export const initialCapture: CaptureDefaults = { dim:.42,border:brand.brand.cyan,threshold:4 }
