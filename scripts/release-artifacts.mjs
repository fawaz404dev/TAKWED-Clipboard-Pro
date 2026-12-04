import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'

const output = resolve(process.argv[2] ?? 'release')
const result = JSON.parse(await readFile(process.argv[3] ?? join(output,'dependency-tree.json'),'utf8'))
const root = result[0]
const manifest = JSON.parse(await readFile('package.json','utf8'))
const packageId = (name,version) => 'pkg:npm/' + name.replace(/^@/,'%40') + '@' + version
const rootId = packageId(manifest.name,manifest.version)
const components = new Map()
const graph = new Map([[rootId,new Set()]])
const enumerated = new Set()
const unavailable = new Set()
function dependencies(record) {
  return [
    ...Object.entries(record.dependencies ?? {}),
    ...Object.entries(record.optionalDependencies ?? {}),
  ]
}
async function walk(name,item,parent) {
  if (!item.version || !item.path) return
  const ref = packageId(name,item.version)
  if (!components.has(ref)) {
    let contents
    try {
      contents = await readFile(join(item.path,'package.json'),'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') {
        // pnpm list includes lockfile entries for other platforms, even under dependencies.
        unavailable.add(ref)
        return
      }
      throw error
    }
    const data = JSON.parse(contents)
    const license = typeof data.license === 'string' ? data.license : data.license?.type ?? 'UNKNOWN'
    components.set(ref,{
      type:'library','bom-ref':ref,name,version:item.version,purl:ref,
      licenses:[{license:{name:license}}],
      ...(item.resolved ? {externalReferences:[{type:'distribution',url:item.resolved}]} : {}),
    })
    graph.set(ref,new Set())
  }
  graph.get(parent).add(ref)
  if (enumerated.has(item.path) || dependencies(item).length === 0) return
  enumerated.add(item.path)
  for (const [dependency,value] of dependencies(item)) {
    await walk(value.from ?? dependency,value,ref)
  }
}
for (const [name,item] of dependencies(root)) await walk(item.from ?? name,item,rootId)
const runtime = JSON.parse(await readFile('node_modules/electron/package.json','utf8'))
await walk('electron',{version:runtime.version,path:'node_modules/electron'},rootId)
for (const [name,version] of Object.entries(manifest.dependencies)) {
  if (!components.has(packageId(name,version))) throw new Error('Missing direct runtime dependency ' + name)
}
if (!components.has(packageId('@img/sharp-win32-x64',manifest.dependencies.sharp))) {
  throw new Error('Missing Sharp Windows x64 distribution')
}
const all = [...components.values()].sort((a,b) => a.name.localeCompare(b.name))
const serial = 'urn:uuid:' + randomUUID()
await writeFile(join(output,'takwed-sbom.cdx.json'),JSON.stringify({
  bomFormat:'CycloneDX',specVersion:'1.6',serialNumber:serial,version:1,
  metadata:{timestamp:new Date().toISOString(),component:{
    type:'application','bom-ref':rootId,name:manifest.name,version:manifest.version,purl:rootId,
    licenses:[{license:{id:'GPL-3.0-only'}}],
  }},
  components:all,
  dependencies:[...graph].map(([ref,child])=>({ref,dependsOn:[...child].sort()})),
},null,2) + '\n')
const csv = (value) => '"' + String(value).replaceAll('"','""') + '"'
await writeFile(join(output,'dependency-licenses.csv'),[
  'package,version,license',
  ...all.map(item => [item.name,item.version,item.licenses[0].license.name].map(csv).join(',')),
].join('\n') + '\n')
const files=(await readdir(output,{withFileTypes:true})).filter(file => file.isFile() &&
  /(?:\.exe|\.blockmap|latest\.yml|\.cdx\.json|dependency-licenses\.csv|security-audit\.json)$/.test(file.name))
const sums=[]
for (const {name} of files.sort((a,b)=>a.name.localeCompare(b.name))) {
  const hash=createHash('sha256')
  for await (const chunk of createReadStream(join(output,name))) hash.update(chunk)
  sums.push(hash.digest('hex')+'  '+name)
}
await writeFile(join(output,'SHA256SUMS.txt'),sums.join('\n')+'\n')
console.info('Generated release checksums and an SBOM for %d installed packages.',all.length)
console.info('Excluded %d dependency entries absent from this Windows installation.',unavailable.size)

