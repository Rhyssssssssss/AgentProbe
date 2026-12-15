import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'

// Publish only the recording and the six reports it references.
const file = 'snapshot.json'
const data = JSON.parse(readFileSync('demo/' + file, 'utf8'))
const names = [file]
if (
  data.scans.length !== 2 ||
  data.scans.filter((s) => s.protected).length !== 1
)
  throw new Error('Expected one recording per scan mode')
for (const scan of data.scans) {
  if (
    !/^[a-f0-9-]{36}$/.test(scan.id) ||
    scan.status !== 'completed' ||
    data.findings[scan.id].length !== scan.total_cases ||
    !data.events[scan.id].length
  )
    throw new Error('Invalid recording')
  for (const ext of ['pdf', 'html', 'json'])
    names.push(`agentprobe-${scan.id}.${ext}`)
}
mkdirSync('dist-demo/demo', { recursive: true })
for (const name of names) copyFileSync('demo/' + name, 'dist-demo/demo/' + name)
