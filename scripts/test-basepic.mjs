import assert from 'node:assert/strict'
import sharp from 'sharp'

const endpoint = 'https://basepic.com/api/v1/images'
const png = await sharp({
  create:{width:16,height:16,channels:3,background:'#0866d6'},
}).png().toBuffer()
const request = (url, options={}) => fetch(url,{
  ...options,signal:AbortSignal.timeout(20_000),redirect:'error',
})
let id
let secret
try {
  const response = await request(endpoint,{method:'POST',headers:{'Content-Type':'image/png'},body:png})
  assert.equal(response.status,201,'BasePic rejected the synthetic image')
  const result = await response.json()
  assert.match(result.id,/^[a-z0-9_-]{1,80}$/i)
  assert.match(result.delete_key,/^[\x21-\x7e]{8,256}$/)
  id = result.id
  secret = result.delete_key
  for (const field of ['page_url','image_url']) {
    const url = new URL(result[field])
    assert.ok(url.hostname === 'basepic.com' && url.protocol === 'https:','Unexpected BasePic URL')
    const visible = await request(url)
    assert.ok(visible.ok,'BasePic link could not be opened')
    if (field === 'image_url') assert.match(visible.headers.get('content-type') ?? '',/^image\//)
    await visible.body?.cancel()
  }
  console.info('BasePic accepted a synthetic PNG without an expiry parameter. Share and direct image URLs responded.')
} finally {
  if (id && secret) {
    const deletion = await request(endpoint + '/' + id,{method:'DELETE',headers:{'X-Delete-Key':secret}})
    assert.ok(deletion.ok,'BasePic did not accept fixture deletion')
    console.info('BasePic accepted the fixture deletion.')
  }
}
