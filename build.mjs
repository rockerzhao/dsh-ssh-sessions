import { build } from 'esbuild'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const tempFile = path.join(root, '.client.cjs')

await build({
  entryPoints: [path.join(root, 'src/client/index.jsx')],
  bundle: true,
  format: 'cjs',
  platform: 'browser',
  target: ['chrome120'],
  jsx: 'transform',
  loader: { '.css': 'text' },
  external: ['react'],
  outfile: tempFile,
  legalComments: 'none',
  logLevel: 'warning',
})

const code = await fs.readFile(tempFile, 'utf8')
const wrapped = [
  'window.__ModuleLoader__.load({',
  "  id: '@local/dsh-ssh-sessions',",
  '  factory(require) {',
  '    const module = { exports: {} };',
  '    const exports = module.exports;',
  '    (function (module, exports, require) {',
  code,
  '    })(module, module.exports, require);',
  '    return module.exports;',
  '  },',
  '});',
  '',
].join('\n')

await fs.writeFile(path.join(root, 'client.js'), wrapped, 'utf8')
await fs.rm(tempFile, { force: true })
console.log(`built client.js (${Buffer.byteLength(wrapped)} bytes)`)

await build({
  entryPoints: [path.join(root, 'src/detached/main.jsx')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  jsx: 'transform',
  loader: { '.css': 'text' },
  minify: true,
  legalComments: 'none',
  outfile: path.join(root, 'detach.js'),
  logLevel: 'warning',
})
console.log(`built detach.js (${(await fs.stat(path.join(root, 'detach.js'))).size} bytes)`)
