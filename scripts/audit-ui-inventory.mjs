import { globSync, readFileSync } from 'node:fs'
import ts from 'typescript'

const instances = []
const dependencies = new Map()
const rendererFiles = globSync('src/renderer/**/*.tsx').sort()

for (const file of rendererFiles) {
  const path = file.replaceAll('\\','/')
  const source = ts.createSourceFile(path,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue
    const module = node.moduleSpecifier.text
    if (!module.startsWith('./') || module.endsWith('.css')) continue
    const files = dependencies.get(module) ?? new Set()
    files.add(path)
    dependencies.set(module,files)
  }
  inspect(source)

  function inspect(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningFragment(node) || ts.isJsxText(node)) {
      const literal = ts.isJsxText(node) ? node.getText(source).trim() : undefined
      if (literal !== '') {
        const at = source.getLineAndCharacterOfPosition(node.getStart(source))
        const element = ts.isJsxOpeningFragment(node) ? 'Fragment' : ts.isJsxText(node) ? '#text' : node.tagName.getText(source)
        instances.push({
          id:`${path}:${at.line+1}:${at.character+1}`,element,status:'DISCOVERED',
          attributes:'attributes' in node ? node.attributes.properties.map(prop =>
            ts.isJsxAttribute(prop) ? prop.name.getText(source) : 'spread') : [],
        })
      }
    }
    ts.forEachChild(node,inspect)
  }
}

const elements = Object.groupBy(instances,instance=>instance.element)
const sharedModules = Object.fromEntries([...dependencies.entries()]
  .filter(([,files])=>files.size>1).sort(([left],[right])=>left.localeCompare(right))
  .map(([module,files])=>[module,[...files]]))
process.stdout.write(JSON.stringify({
  rendererFiles:rendererFiles.length,
  declarations:instances.length,
  distinctElementNames:Object.keys(elements).length,
  byElement:Object.fromEntries(Object.entries(elements).map(([name,items])=>[name,items.length])),
  sharedModules,
  instances,
},null,2)+'\n')
