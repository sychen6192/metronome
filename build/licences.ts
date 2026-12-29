/**
 * licences.txt: the notices of everything third-party in the build, which their licences ask to
 * travel with it. The code's are read from the installed packages, the fonts' from src/fonts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

interface Work {
  /** What it is, as its notice is headed. */
  title: string
  /** The licence file, from the repository's root. */
  file: string
  /** Where the part that concerns us ends (Vite's file goes on with the licences of its own tools). */
  until?: string
}

const FONTS: readonly Work[] = [
  { title: 'Bravura (the "Metronome Engraved" font)', file: 'src/fonts/LICENSE-Bravura.txt' },
  { title: 'Old Standard TT (also the "Metronome Score Italic" font)', file: 'src/fonts/LICENSE-OldStandardTT.txt' },
  { title: 'Noto Sans TC (the "Metronome Sans TC" font)', file: 'src/fonts/LICENSE-NotoSansTC.txt' },
  { title: 'Noto Serif TC (the "Metronome Wordmark" font)', file: 'src/fonts/LICENSE-NotoSerifTC.txt' },
  { title: 'Cookie (the "Metronome Coffee" font)', file: 'src/fonts/LICENSE-Cookie.txt' },
]

const CODE: readonly Work[] = [
  { title: 'Workbox (workbox-window, -core, -precaching, -routing, -strategies)', file: 'node_modules/workbox-window/LICENSE' },
  { title: 'vite-plugin-pwa', file: 'node_modules/vite-plugin-pwa/LICENSE' },
  { title: 'Vite', file: 'node_modules/vite/LICENSE.md', until: '# Licenses of bundled dependencies' },
]

export function licences(root: string): string {
  const notices = [...CODE, ...FONTS].map(({ title, file, until }) => {
    const text = readFileSync(resolve(root, file), 'utf8')
    const end = until === undefined ? text.length : text.indexOf(until)
    if (end === -1) throw new Error(`${file} no longer has "${until}"`)
    const rule = '='.repeat(80)
    return `${rule}\n${title}\n${rule}\n\n${text.slice(0, end).trim()}\n`
  })
  const cup = 'The cup on the support button is from Simple Icons (simpleicons.org), CC0 1.0: no notice needed.\n'
  return [`Third-party software and fonts in this metronome.\n${cup}`, ...notices].join('\n\n')
}
