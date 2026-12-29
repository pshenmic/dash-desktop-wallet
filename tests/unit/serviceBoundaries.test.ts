import {readFileSync, readdirSync} from 'node:fs'
import {dirname, relative, resolve, sep} from 'node:path'
import ts from 'typescript'
import {expect, it} from 'vitest'

const root = resolve('src/main/src')
const transports = new Set([
  'services/core/WalletSyncService',
  'services/platform/PlatformWorkerService',
  'services/core/DashscanClient',
])

it('keeps composition of business services outside services and their helpers', () => {
  const violations: string[] = []
  for (const area of ['services', 'utils', 'providers', 'protocol']) {
    const directory = resolve(root, area)
    for (const file of readdirSync(directory, {recursive: true, encoding: 'utf8'})) {
      if (!file.endsWith('.ts')) continue
      const source = resolve(directory, file)
      const {importedFiles} = ts.preProcessFile(readFileSync(source, 'utf8'))
      for (const {fileName} of importedFiles) {
        if (!fileName.startsWith('.')) continue
        const target = relative(root, resolve(dirname(source), fileName)).split(sep).join('/').replace(/\.(ts|js)$/, '')
        const crossLayer = area === 'services' && file.startsWith(`core${sep}`) && target.startsWith('services/platform/')
        const businessService = target.startsWith('services/') && !transports.has(target)
        if (crossLayer || businessService || /^(api|processes|bootstrap)\//.test(target)) {
          violations.push(`${relative(root, source)} -> ${target}`)
        }
      }
    }
  }
  expect(violations).toEqual([])
})
