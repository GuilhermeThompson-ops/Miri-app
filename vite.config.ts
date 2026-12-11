import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

// Gera o service worker com a lista de arquivos do build (casca offline do app).
function serviceWorker(): Plugin {
  return {
    name: 'miri-sw',
    apply: 'build',
    writeBundle(opts) {
      const out = opts.dir!
      const files: string[] = []
      const walk = (d: string) => {
        for (const f of fs.readdirSync(d)) {
          const p = path.join(d, f)
          if (fs.statSync(p).isDirectory()) walk(p)
          else files.push('/' + path.relative(out, p).split(path.sep).join('/'))
        }
      }
      walk(out)
      const shell = files.filter(f => !f.endsWith('_headers') && !f.endsWith('_redirects') && f !== '/sw.js')
      const hash = createHash('sha256')
      for (const f of shell) hash.update(f + fs.readFileSync(path.join(out, f)).length)
      const version = hash.digest('hex').slice(0, 10)
      const tpl = fs.readFileSync(path.resolve('src/sw-template.js'), 'utf8')
      fs.writeFileSync(path.join(out, 'sw.js'),
        tpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['/', ...shell.filter(f => f !== '/index.html')])))
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  build: { target: 'safari16', assetsInlineLimit: 0 },
})
