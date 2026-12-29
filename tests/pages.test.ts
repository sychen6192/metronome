import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { licences } from '../build/licences'
import {
  headTags,
  manifest,
  notFoundPage,
  pagePath,
  pageUrl,
  renderPage,
  robots,
  sitemap,
  structuredData,
  withPolicy,
  type Site,
} from '../build/pages'
import { privacyPage } from '../build/privacy'
import { messagesFor } from '../src/i18n'

const template = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8')
const PROJECT_SITE: Site = { url: 'https://example.github.io/metronome/', base: '/metronome/' }
const ROOT_SITE: Site = { url: 'https://metronome.example/', base: '/' }

const CJK = /[　-〿㐀-鿿＀-￯]/
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
const tags = (html: string, pattern: RegExp) => html.match(pattern) ?? []
const body = (html: string) => html.slice(html.indexOf('<body'), html.indexOf('</body>'))

/** The page's alternate links as {hreflang: href}. */
function alternates(html: string): Record<string, string> {
  return Object.fromEntries(
    tags(html, /<link rel="alternate"[^>]*>/g).map((tag) => [attribute(tag, 'hreflang'), attribute(tag, 'href')]),
  )
}

describe('page URLs', () => {
  it('puts Chinese at the root and English under en/', () => {
    expect(pageUrl(PROJECT_SITE, 'zh-Hant')).toBe('https://example.github.io/metronome/')
    expect(pageUrl(PROJECT_SITE, 'en')).toBe('https://example.github.io/metronome/en/')
    expect(pagePath(PROJECT_SITE, 'en')).toBe('/metronome/en/')
    expect(pagePath(ROOT_SITE, 'zh-Hant')).toBe('/')
  })
})

describe.each([PROJECT_SITE, ROOT_SITE])('renderPage on $url', (site) => {
  const zh = renderPage(template, 'zh-Hant', site)
  const en = renderPage(template, 'en', site)

  it('writes each page in its own language', () => {
    for (const [html, language] of [[zh, 'zh-Hant'], [en, 'en']] as const) {
      const messages = messagesFor(language)
      expect(html).toContain(`<html lang="${language}"`)
      expect(html).toContain(`<title>${messages.pageTitle}</title>`)
      expect(html).toContain(`<meta name="description" content="${messages.pageDescription}" />`)
      expect(html).toContain(`<meta name="apple-mobile-web-app-title" content="${messages.appTitle}" />`)
      expect(html).toContain(`data-i18n="subdivision">${messages.subdivision}</span>`)
      expect(html).toContain(`data-i18n-label="meter" aria-label="${messages.meter}"`)
      expect(html).toContain(`data-i18n="accentHint">${messages.accentHint}</span>`)
    }
  })

  it('leaves no Chinese on the English page but the link to the Chinese page', () => {
    const chineseLink = /<a\b[^>]*data-language="zh-Hant"[^>]*>中文<\/a>/
    expect(body(en)).toMatch(chineseLink)
    const rest = body(en).replace(chineseLink, '').replace(/<!--[\s\S]*?-->/g, '')
    expect(rest).not.toMatch(CJK)
    expect(en.slice(0, en.indexOf('<body'))).not.toMatch(/<title>[^<]*[㐀-鿿]/)
  })

  it('translates labels and tooltips too', () => {
    const labelled = tags(en, /<[^>]*\sdata-i18n-(?:label|title)="[^"]*"[^>]*>/g)
    expect(labelled.length).toBeGreaterThan(5)
    for (const tag of labelled) expect(tag).not.toMatch(CJK)
  })

  it('links the language switch to both pages and marks the current one', () => {
    for (const [html, current] of [[zh, 'zh-Hant'], [en, 'en']] as const) {
      const links = tags(html, /<a\b[^>]*\sdata-language="[^"]*"[^>]*>/g)
      expect(links).toHaveLength(2)
      for (const link of links) {
        const language = attribute(link, 'data-language') as 'zh-Hant' | 'en'
        expect(attribute(link, 'href')).toBe(pagePath(site, language))
        expect(attribute(link, 'aria-current')).toBe(language === current ? 'page' : undefined)
      }
    }
  })

  it('gives each page its own canonical and the same reciprocal hreflang set', () => {
    expect(zh).toContain(`<link rel="canonical" href="${site.url}" />`)
    expect(en).toContain(`<link rel="canonical" href="${site.url}en/" />`)
    const expected = { 'zh-Hant': site.url, en: `${site.url}en/`, 'x-default': `${site.url}en/` }
    expect(alternates(zh)).toEqual(expected)
    expect(alternates(en)).toEqual(expected)
  })

  it('puts the head tags inside <head>, once', () => {
    for (const html of [zh, en]) {
      expect(tags(html, /<link rel="canonical"/g)).toHaveLength(1)
      expect(html.indexOf('<link rel="canonical"')).toBeLessThan(html.indexOf('</head>'))
    }
  })
})

describe('renderPage', () => {
  it('rejects a message key the dictionary lacks', () => {
    const broken = template.replace('data-i18n="subdivision"', 'data-i18n="noSuchKey"')
    expect(() => renderPage(broken, 'en', ROOT_SITE)).toThrow(/noSuchKey/)
  })
})

describe('headTags', () => {
  const head = headTags('en', PROJECT_SITE)
  const meta = (property: string) => new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(head)?.[1]

  it('describes the page for link previews', () => {
    const messages = messagesFor('en')
    expect(meta('og:url')).toBe('https://example.github.io/metronome/en/')
    expect(meta('og:title')).toBe(messages.pageTitle)
    expect(meta('og:locale')).toBe('en_US')
    expect(meta('og:locale:alternate')).toBe('zh_TW')
    expect(meta('og:image')).toBe('https://example.github.io/metronome/og-image.png')
    expect(meta('og:image:width')).toBe('1200')
    expect(meta('og:image:height')).toBe('630')
    expect(meta('og:image:alt')).toBe(messages.ogImageAlt)
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />')
  })

  it('embeds structured data that parses back', () => {
    const json = /<script type="application\/ld\+json">([^<]*)<\/script>/.exec(head)?.[1]
    expect(JSON.parse(json ?? '')).toEqual(structuredData('en', PROJECT_SITE))
  })
})

describe('structuredData', () => {
  it('describes the site and a free web app, with no ratings', () => {
    const data = structuredData('zh-Hant', ROOT_SITE) as { '@graph': Array<Record<string, unknown>> }
    const [site, app] = data['@graph']
    expect(site).toMatchObject({ '@type': 'WebSite', url: ROOT_SITE.url })
    expect(app).toMatchObject({
      '@type': 'WebApplication',
      url: ROOT_SITE.url,
      inLanguage: 'zh-Hant',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0' },
      isPartOf: { '@id': site?.['@id'] },
    })
    expect(JSON.stringify(data)).not.toMatch(/aggregateRating|review/i)
  })

  it('gives the English page its own app entry', () => {
    const [, app] = (structuredData('en', PROJECT_SITE) as { '@graph': Array<Record<string, unknown>> })['@graph']
    expect(app).toMatchObject({
      '@id': 'https://example.github.io/metronome/en/#app',
      url: 'https://example.github.io/metronome/en/',
      name: 'Metronome',
      inLanguage: 'en',
      description: messagesFor('en').pageDescription,
    })
  })
})

describe('sitemap', () => {
  const xml = sitemap(PROJECT_SITE)

  it('lists both pages, each with every language version', () => {
    const urls = tags(xml, /<url>[\s\S]*?<\/url>/g)
    expect(urls.map((url) => /<loc>([^<]*)<\/loc>/.exec(url)?.[1])).toEqual([
      'https://example.github.io/metronome/',
      'https://example.github.io/metronome/en/',
    ])
    const expected = {
      'zh-Hant': 'https://example.github.io/metronome/',
      en: 'https://example.github.io/metronome/en/',
      'x-default': 'https://example.github.io/metronome/en/',
    }
    for (const url of urls) {
      const links = tags(url, /<xhtml:link [^>]*\/>/g).map((tag) => [attribute(tag, 'hreflang'), attribute(tag, 'href')])
      expect(Object.fromEntries(links)).toEqual(expected)
      expect(links).toHaveLength(3)
    }
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset /)
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
  })
})

describe('robots', () => {
  it('allows everything and names the sitemap', () => {
    expect(robots(ROOT_SITE)).toBe('User-agent: *\nAllow: /\n\nSitemap: https://metronome.example/sitemap.xml\n')
  })
})

describe('manifest', () => {
  it('is one app (one id) that opens on the language page it was installed from', () => {
    const zh = manifest('zh-Hant', PROJECT_SITE)
    const en = manifest('en', PROJECT_SITE)
    expect(zh.id).toBe(en.id)
    expect(zh.start_url).toBe('/metronome/')
    expect(en.start_url).toBe('/metronome/en/')
    expect(en.scope).toBe('/metronome/')
    expect(en.name).toBe('Metronome')
    expect(en.lang).toBe('en')
    for (const icon of en.icons) expect(icon.src.startsWith('/metronome/')).toBe(true)
  })
})

describe('notFoundPage', () => {
  it('is not indexed and links to both pages', () => {
    const html = notFoundPage(PROJECT_SITE)
    expect(html).toContain('<meta name="robots" content="noindex" />')
    expect(html).toContain('href="/metronome/"')
    expect(html).toContain('href="/metronome/en/"')
  })
})

describe('withPolicy', () => {
  const policy = (html: string) => /<meta http-equiv="Content-Security-Policy" content="([^"]*)" \/>/.exec(html)?.[1]

  it('comes before everything it is about', () => {
    const html = withPolicy(renderPage(template, 'zh-Hant', ROOT_SITE))
    const at = html.indexOf('Content-Security-Policy')
    expect(at).toBeGreaterThan(0)
    for (const loaded of ['<link', '<script', '<body']) expect(html.indexOf(loaded)).toBeGreaterThan(at)
  })

  it('allows this site only, and nothing written into the page', () => {
    const allowed = policy(withPolicy('<meta charset="UTF-8" />'))
    expect(allowed).toContain("default-src 'none'")
    expect(allowed).toContain("script-src 'self'")
    expect(allowed).not.toMatch(/unsafe|https?:|data:|\*/)
  })

  it('refuses a page it has no place in', () => {
    expect(() => withPolicy('<p>')).toThrow(/charset/)
  })

  it('lets the 404 page have exactly the style it is written with', () => {
    const html = notFoundPage(ROOT_SITE)
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1]
    expect(policy(html)).toContain(`style-src 'sha256-${createHash('sha256').update(style ?? '').digest('base64')}'`)
  })
})

describe.each([PROJECT_SITE, ROOT_SITE])('privacyPage on $url', (site) => {
  const zh = privacyPage('zh-Hant', site)
  const en = privacyPage('en', site)

  it('is one page per language, each naming both', () => {
    const expected = { 'zh-Hant': `${site.url}privacy/`, en: `${site.url}en/privacy/` }
    for (const [html, language] of [[zh, 'zh-Hant'], [en, 'en']] as const) {
      expect(html).toContain(`<html lang="${language}">`)
      expect(html).toContain(`<link rel="canonical" href="${expected[language]}" />`)
      expect(alternates(html)).toEqual(expected)
    }
    expect(body(en).replace('>中文</a>', '')).not.toMatch(CJK)
  })

  it('leads back to the metronome, and on to the licences', () => {
    expect(zh).toContain(`<a class="secondary" href="${pagePath(site, 'zh-Hant')}">`)
    expect(en).toContain(`<a class="secondary" href="${pagePath(site, 'en')}">`)
    for (const html of [zh, en]) expect(html).toContain(`href="${site.base}licences.txt"`)
  })

  it('names everything the app stores', () => {
    const source = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8')
    // A new kind of data needs a new line on the page: this list and the page change together.
    expect(new Set(source.match(/'metronome:[\w:-]+'/g))).toEqual(
      new Set(["'metronome:accent-hint-seen'", "'metronome:trainer-hint-seen'"]),
    )
    for (const kind of ['設定', '曲目', '操作提示', '離線']) expect(zh).toContain(kind)
  })
})

describe('licences', () => {
  const text = licences(fileURLToPath(new URL('..', import.meta.url)))

  it('carries the notice of every font and library in the build', () => {
    for (const holder of ['Google LLC', 'Anthony Fu', 'VoidZero Inc.', 'Steinberg Media Technologies GmbH', 'Old Standard Project Authors', 'Adobe', 'Ania Kruk']) {
      expect(text).toContain(holder)
    }
    expect(text.match(/SIL OPEN FONT LICENSE/g)).toHaveLength(5)
    expect(text.match(/obtaining a copy\s+of this software/g)).toHaveLength(3)
  })

  it('leaves out the licences of tools that are not', () => {
    expect(text).not.toContain('Bundled dependencies')
  })
})
