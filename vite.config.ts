/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { licences } from './build/licences.ts'
import { manifest, notFoundPage, renderPage, robots, sitemap, withPolicy, type Site } from './build/pages.ts'
import { privacyPage } from './build/privacy.ts'
import type { Language } from './src/i18n.ts'

const root = fileURLToPath(new URL('.', import.meta.url))
// GitHub Pages serves the app from /<repo>/, so the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH ?? '/'
const withSlash = (url: string) => (url.endsWith('/') ? url : `${url}/`)
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const { homepage } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { homepage: string }
/**
 * The canonical public URL, package.json "homepage" (SITE_URL overrides it). Every build, on any
 * host, points search engines there, so a second host never competes with it.
 */
const site: Site = { url: withSlash(process.env.SITE_URL ?? homepage), base }

/**
 * The pages, two of each. index.html is the Chinese app page and the template for the English one,
 * both written out with their own text and search tags (build/pages.ts); the page on privacy and
 * licences is written by build/privacy.ts. On disk, all but index.html are empty stand-ins.
 */
const template = () => readFileSync(resolve(root, 'index.html'), 'utf8')
const pages: Record<string, { file: string; language: Language; write: () => string }> = {
  main: { file: 'index.html', language: 'zh-Hant', write: () => renderPage(template(), 'zh-Hant', site) },
  en: { file: 'en/index.html', language: 'en', write: () => renderPage(template(), 'en', site) },
  privacy: { file: 'privacy/index.html', language: 'zh-Hant', write: () => privacyPage('zh-Hant', site) },
  enPrivacy: { file: 'en/privacy/index.html', language: 'en', write: () => privacyPage('en', site) },
}
const pageAt = (filename: string) => Object.values(pages).find(({ file }) => resolve(root, file) === resolve(filename))

/** Writes the pages, and beside them the sitemap, robots.txt, 404 page, English manifest and licences. */
function languagePages(): Plugin[] {
  return [
    {
      name: 'metronome:language-pages',
      transformIndexHtml: {
        order: 'pre',
        handler: (html, ctx) => pageAt(ctx.filename)?.write() ?? html,
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(site) })
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(site) })
        this.emitFile({ type: 'asset', fileName: '404.html', source: notFoundPage(site) })
        this.emitFile({ type: 'asset', fileName: 'en/manifest.webmanifest', source: JSON.stringify(manifest('en', site)) })
        this.emitFile({ type: 'asset', fileName: 'licences.txt', source: licences(root) })
      },
    },
    {
      // After vite-plugin-pwa has linked its (Chinese) manifest into every page.
      name: 'metronome:finished-pages',
      enforce: 'post',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          const english = pageAt(ctx.filename)?.language === 'en'
          const page = english ? html.replace(`href="${base}manifest.webmanifest"`, `href="${base}en/manifest.webmanifest"`) : html
          // The dev server works with inline scripts and styles of its own.
          return ctx.server ? page : withPolicy(page)
        },
      },
    },
  ]
}

const [writtenPages, finishedPages] = languagePages()

export default defineConfig({
  base,
  build: {
    target: 'es2022',
    // The three small font subsets stay files: inlined, they would sit in the stylesheet that
    // blocks the first paint, though one is only for the trainer and one for the foot of the page.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    rolldownOptions: {
      input: Object.fromEntries(Object.entries(pages).map(([name, { file }]) => [name, resolve(root, file)])),
    },
  },
  plugins: [
    writtenPages!,
    VitePWA({
      // "prompt" instead of "autoUpdate": never reload the page while the metronome is playing.
      registerType: 'prompt',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: manifest('zh-Hant', site),
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // Not for offline use: the large icons are only fetched when the app is installed.
        globIgnores: ['404.html', 'og-image.png', 'pwa-512x512.png', 'maskable-icon-512x512.png', 'apple-touch-icon-180x180.png'],
        cleanupOutdatedCaches: true,
        // Both pages answer from the precache with any query string (?ref=…, ?gclid=…).
        ignoreURLParametersMatching: [/./],
        // Other navigations to the app's pages (/en without its slash) get the app, which reads its
        // language from the URL; sitemap.xml, robots.txt and unknown paths go to the server.
        navigateFallback: 'index.html',
        navigateFallbackAllowlist: [new RegExp(`^${escapeRegExp(base)}(en/?)?(\\?.*)?$`)],
      },
    }),
    finishedPages!,
  ],
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
