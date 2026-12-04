import { describe, expect, it } from 'vitest'
import { intersect, localBox, screenExtent, selectionBounds, supportedCapture } from '../../src/main/capture-geometry'

const portrait = {x:-1080,y:-480,width:1080,height:1920}
const main = {x:0,y:0,width:2560,height:1440}
const above = {x:0,y:-1080,width:2560,height:1080}
const desktop = screenExtent([portrait,main,above])

describe('multi-display capture geometry',() => {
  it('uses signed native coordinates for rotated and vertically offset displays',() => {
    expect(desktop).toEqual({x:-1080,y:-1080,width:3640,height:2520})
    const box=selectionBounds({start:{x:0.5,y:0.25},end:{x:2,y:0.5}},portrait,desktop)
    expect(box).toEqual({x:-540,y:0,width:1620,height:480})
    expect(intersect(box,main)).toEqual({x:0,y:0,width:1080,height:480})
    expect(intersect(box,above)).toBeNull()
  })

  it('produces the same selection when dragged in reverse and projects onto a different DPI',() => {
    const left=selectionBounds({start:{x:0.125,y:0.5},end:{x:-0.125,y:0.25}},main,desktop)
    const right=selectionBounds({start:{x:0.125,y:0.25},end:{x:-0.125,y:0.5}},main,desktop)
    expect(left).toEqual({x:-320,y:360,width:640,height:360})
    expect(right).toEqual(left)
    expect(localBox(intersect(right,main)!,main)).toEqual({x:0,y:0.25,width:0.125,height:0.25})
  })

  it('keeps axis-aligned drags drawable and clamps external pointer coordinates',() => {
    expect(selectionBounds({start:{x:1,y:1},end:{x:90,y:1}},main,desktop))
      .toEqual({x:2559,y:1439,width:1,height:1})
    expect(selectionBounds({start:{x:0.5,y:0.5},end:{x:0.5,y:-100}},main,desktop))
      .toEqual({x:1280,y:-1080,width:1,height:1800})
  })

  it('limits the result dimensions rather than the monitor count',() => {
    expect(supportedCapture(desktop)).toBe(true)
    const wall = Array.from({length:12},(_,index) => ({x:(index%4)*1920,y:Math.floor(index/4)*1080,width:1920,height:1080}))
    expect(supportedCapture(screenExtent(wall))).toBe(true)
    expect(supportedCapture({x:0,y:0,width:10_000,height:6_000})).toBe(false)
    expect(supportedCapture({x:0,y:0,width:20_000,height:100})).toBe(false)
  })
})
