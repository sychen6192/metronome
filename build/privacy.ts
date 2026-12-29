/**
 * The page about privacy and licences, one per language (/privacy/ and /en/privacy/): plain HTML
 * that needs no script. What it says must stay true of the app, so a change to what is stored, to
 * the host or to what the page loads belongs here too.
 */
import type { Language } from '../src/i18n.ts'
import { messagesFor } from '../src/i18n.ts'
import { LANGUAGES, pagePath, pageUrl, type Site } from './pages.ts'

export const PRIVACY_PATH = 'privacy/'
const UPDATED = { 'zh-Hant': '2026 年 12 月 29 日', en: '29 December 2026' } as const
const ISSUES = 'https://github.com/sychen6192/metronome/issues'
const GITHUB_PRIVACY = 'https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'

interface Text {
  title: string
  description: string
  updated: string
  back: string
  body: (site: Site) => string
}

const TEXT: Record<Language, Text> = {
  'zh-Hant': {
    title: '隱私權與授權',
    description: '這個節拍器不收集你的資料：不用註冊，沒有 cookie、廣告和流量分析。設定和曲目只存在你的瀏覽器裡。',
    updated: '更新日期',
    back: '回到節拍器',
    body: (site) => `
        <h2>隱私權</h2>
        <p>這個節拍器不收集你的資料：不用註冊，沒有 cookie、廣告和流量分析，打開之後也不會連到其他網站。</p>

        <h3>留在你裝置上的資料</h3>
        <p>下面這些只存在你目前用的瀏覽器裡，不會傳出去：</p>
        <ul>
          <li>設定：速度、拍號、重音、細分拍、音色、音量、加速練習和語言</li>
          <li>你存的曲目：曲名，以及速度、拍號、重音、細分拍和加速練習</li>
          <li>哪些操作提示已經看過</li>
          <li>網站本身的檔案，讓你離線也能用</li>
        </ul>
        <p>想刪除，清掉瀏覽器裡這個網站的資料就好。資料只有你手上這一份，刪掉就找不回來。</p>
        <p>用 iPhone 或 Mac 的 Safari 要留意：Safari 會清掉一陣子沒碰的網站資料。用 Safari 的日子累計滿七天，期間都沒有打開這裡，曲目就可能不見。加到主畫面的 App 不受影響，但它和 Safari 各存各的。</p>
        <p>想留備份，在「曲目」按「編輯」，再按「分享全部」，把連結存起來。換裝置時，打開連結就能加入；也可以把連結貼進曲名欄。</p>

        <h3>分享連結</h3>
        <p>分享的曲目寫在連結裡 <code>#</code> 後面的部分，瀏覽器不會把這一段送到伺服器。拿到連結的人都看得到內容，包括你用來傳送的通訊軟體。</p>

        <h3>網站主機</h3>
        <p>網站放在 GitHub Pages。你打開網站時，GitHub 會基於安全考量記錄你的 IP 位址，詳見 <a href="${GITHUB_PRIVACY}">GitHub 的隱私權聲明</a>（英文）。</p>

        <h3>贊助按鈕</h3>
        <p>「Buy me a coffee」只是一個連結，按下去才會離開這裡、前往 buymeacoffee.com，之後適用對方的隱私權政策。</p>

        <h3>聯絡</h3>
        <p>有問題或建議，請到 <a href="${ISSUES}">GitHub</a> 留言。那裡是公開的，請不要貼個人資料。</p>

        <h2>授權</h2>
        <p>這個節拍器用了這些開放授權的作品：</p>
        <ul>
          <li>記譜數字與音符：Bravura，Steinberg Media Technologies GmbH（SIL OFL 1.1）</li>
          <li>速度術語：Old Standard TT，The Old Standard Project Authors（SIL OFL 1.1）</li>
          <li>中文介面：Noto Sans TC 與 Noto Serif TC，Adobe（SIL OFL 1.1）</li>
          <li>贊助按鈕：Cookie 字型，Ania Kruk（SIL OFL 1.1）；杯子圖示，Simple Icons（CC0 1.0）</li>
          <li>離線使用：Workbox，Google LLC（MIT）；vite-plugin-pwa，Anthony Fu（MIT）</li>
          <li>網頁載入：Vite，VoidZero Inc. and Vite contributors（MIT）</li>
        </ul>
        <p>字型只保留用得到的字，並依授權規定改了名稱。條文全文在 <a href="${site.base}licences.txt" lang="en">licences.txt</a>。</p>`,
  },
  en: {
    title: 'Privacy and licences',
    description:
      'This metronome collects nothing about you: no sign-up, cookies, ads or analytics. Your settings and pieces stay in your browser.',
    updated: 'Last updated',
    back: 'Back to the metronome',
    body: (site) => `
        <h2>Privacy</h2>
        <p>This metronome collects nothing about you. There is no sign-up, there are no cookies, ads or analytics, and once open it contacts no other site.</p>

        <h3>What stays on your device</h3>
        <p>These are kept in the browser you are using now, and are never sent anywhere:</p>
        <ul>
          <li>Your settings: tempo, time signature, accents, subdivision, sound, volume, speed trainer and language</li>
          <li>The pieces you save: their names, and the tempo, time signature, accents, subdivision and speed trainer of each</li>
          <li>Which first-time hints you have seen</li>
          <li>The site’s own files, so that it works offline</li>
        </ul>
        <p>To delete them, clear this site’s data in your browser. Yours is the only copy, so what you delete is gone.</p>
        <p>A note on Safari, on iPhone and Mac: it clears the data of sites left alone for a while. Once you have used Safari on seven days without opening this one, your pieces may be gone. An app added to the home screen isn’t affected, but it and Safari each keep their own.</p>
        <p>To keep a copy, press Edit beside Pieces, then Share all, and save the link. On another device, open the link to add them, or paste it where a piece’s name goes.</p>

        <h3>Shared links</h3>
        <p>The pieces you share are written into the part of the link after the <code>#</code>, which browsers don’t send to the server. Anyone who has the link can read them, and so can the app you send it with.</p>

        <h3>Where the site is hosted</h3>
        <p>The site is on GitHub Pages. When you visit, GitHub logs your IP address for security purposes: see <a href="${GITHUB_PRIVACY}">GitHub’s privacy statement</a>.</p>

        <h3>The support button</h3>
        <p>“Buy me a coffee” is only a link. Pressing it takes you to buymeacoffee.com, where their own privacy policy applies.</p>

        <h3>Contact</h3>
        <p>Questions and suggestions are welcome on <a href="${ISSUES}">GitHub</a>. It is public, so please leave personal details out.</p>

        <h2>Licences</h2>
        <p>This metronome is made with these openly licensed works:</p>
        <ul>
          <li>Numerals and notes: Bravura, Steinberg Media Technologies GmbH (SIL OFL 1.1)</li>
          <li>Tempo markings: Old Standard TT, The Old Standard Project Authors (SIL OFL 1.1)</li>
          <li>Interface text: Noto Sans TC and Noto Serif TC, Adobe (SIL OFL 1.1)</li>
          <li>The support button: Cookie, Ania Kruk (SIL OFL 1.1), and the cup from Simple Icons (CC0 1.0)</li>
          <li>Working offline: Workbox, Google LLC (MIT), and vite-plugin-pwa, Anthony Fu (MIT)</li>
          <li>Loading the page: Vite, VoidZero Inc. and Vite contributors (MIT)</li>
        </ul>
        <p>The fonts hold only the characters used here, and are renamed as their licences ask. The full texts are in <a href="${site.base}licences.txt">licences.txt</a>.</p>`,
  },
}

export function privacyPage(language: Language, site: Site): string {
  const { title, description, updated, back, body } = TEXT[language]
  const { appTitle, language: languageLabel } = messagesFor(language)
  const names: Record<Language, string> = { 'zh-Hant': '中文', en: 'EN' }
  const url = (code: Language) => pageUrl(site, code) + PRIVACY_PATH
  const home = pagePath(site, language)
  return `<!doctype html>
<html lang="${language}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${title}${language === 'en' ? ' | ' : '｜'}${appTitle}</title>
    <meta name="description" content="${description}" />
    <meta name="color-scheme" content="dark light" />
    <meta name="theme-color" content="#172036" media="(prefers-color-scheme: dark)" />
    <meta name="theme-color" content="#f3f5f9" media="(prefers-color-scheme: light)" />
    <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
    <link rel="icon" href="/pwa-192x192.png" sizes="192x192" type="image/png" />
    <link rel="canonical" href="${url(language)}" />
    ${LANGUAGES.map((code) => `<link rel="alternate" hreflang="${code}" href="${url(code)}" />`).join('\n    ')}
    <link rel="stylesheet" href="/src/style.css" />
  </head>
  <body>
    <div class="app">
      <header class="topbar">
        <a class="brand" href="${home}">
          <img class="brand-mark" src="/pwa-64x64.png" srcset="/pwa-64x64.png 1x, /pwa-192x192.png 3x" width="28" height="28" alt="" />
          <span>${appTitle}</span>
        </a>
        <nav class="language" aria-label="${languageLabel}">
          ${LANGUAGES.map(
            (code) =>
              `<a href="${pagePath(site, code)}${PRIVACY_PATH}" hreflang="${code}" lang="${code}"${code === language ? ' aria-current="page"' : ''}>${names[code]}</a>`,
          ).join('\n          ')}
        </nav>
      </header>

      <main class="prose">
        <h1>${title}</h1>
        <p class="updated">${updated}${language === 'en' ? ': ' : '：'}${UPDATED[language]}</p>
${body(site)}

        <p class="back"><a class="secondary" href="${home}">${back}</a></p>
      </main>
    </div>
  </body>
</html>
`
}
