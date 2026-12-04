import { desktopCapturer, screen, type Display } from 'electron'
import sharp from 'sharp'
import type { NativeBridge } from './native'
import { supportedCapture } from './capture-geometry'
import { AppFailure } from './failure'

export async function snapshotDisplay(display:Display,bridge?:NativeBridge) {
  const expected = screen.dipToScreenRect(null,display.bounds)
  if (bridge?.captureDisplay) {
    const {pixels,...bounds} = await bridge.captureDisplay(expected.x,expected.y,expected.width,expected.height)
    const {width,height} = bounds
    if (!supportedCapture(bounds) || pixels.length !== width*height*3) throw new AppFailure('CAPTURE_UNAVAILABLE')
    const png = await sharp(pixels,{raw:{width,height,channels:3}}).png({compressionLevel:1}).toBuffer()
    return {bounds,png}
  }

  // Keep capture available when the Windows addon is unavailable. A thumbnail with altered
  // dimensions cannot safely be treated as a pixel-accurate snapshot.
  if (!supportedCapture(expected)) throw new AppFailure('CAPTURE_UNAVAILABLE')
  const {width,height} = expected
  const sources = await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width,height}})
  const image = sources.find(source => source.display_id === String(display.id))?.thumbnail
  if (!image || image.isEmpty() || image.getSize().width !== width || image.getSize().height !== height) {
    throw new AppFailure('CAPTURE_UNAVAILABLE')
  }
  return {bounds:expected,png:image.toPNG()}
}
