import type { LanguagePreference } from './core/settings.ts'

const zh = {
  appTitle: '節拍器',
  pageTitle: '免費線上節拍器｜指揮拍式圖、重音、細分拍，可離線使用',
  pageDescription:
    '打開就能用的免費線上節拍器，不用下載、不用註冊。指揮拍式圖讓你用眼角就跟得上拍子；支援重音、八分／三連音／十六分／搖擺、打拍測速和加速練習，還能安裝到手機離線使用。',
  ogImageAlt: '節拍器 Metronome：指揮拍式圖與速度記號 ♩ = 120',
  featureList: '指揮拍式圖、拍號與複拍子、重音與靜音、細分拍（八分、三連音、十六分、搖擺）、打拍測速、加速練習、曲目清單與分享連結、離線使用、可安裝到主畫面',
  otherLanguage: 'This metronome is also in English.',
  switchLanguage: 'English',
  install: '安裝 App',
  installSteps: '點瀏覽器的「分享」按鈕，再選「加入主畫面」。',
  language: '語言',
  pattern: '拍式圖：指揮棒依拍子移動',
  play: '開始',
  stop: '停止',
  playTitle: '開始／停止（空白鍵）',
  tap: '打拍',
  tapTitle: '依點擊節奏設定速度（T）',
  tempo: '速度',
  tempoValue: '{bpm} BPM，{marking}',
  tempoInput: '速度（BPM）',
  tempoInputTitle: '點一下輸入速度',
  slower: '減慢',
  faster: '加快',
  slowerTitle: '減慢（↓，Shift+↓ 減 10）',
  fasterTitle: '加快（↑，Shift+↑ 加 10）',
  beatsGroup: '小節拍點',
  accentHint: '點數字切換：重音 → 一般 → 靜音',
  beatLabel: '第 {n} 拍：{state}',
  'accent.accent': '重音',
  'accent.normal': '一般',
  'accent.mute': '靜音',
  meter: '拍號',
  fewerBeats: '減少拍數',
  moreBeats: '增加拍數',
  'beat.quarter': '以四分音符為一拍',
  'beat.eighth': '以八分音符為一拍',
  'beat.dotted-quarter': '以附點四分音符為一拍',
  'beat.half': '以二分音符為一拍',
  subdivision: '細分拍',
  'note.half': '二分音符',
  'note.quarter': '四分音符',
  'note.dottedQuarter': '附點四分音符',
  'note.eighth': '八分音符',
  'note.sixteenth': '十六分音符',
  'note.thirtySecond': '三十二分音符',
  'note.triplet': '三連音',
  'note.swing': '搖擺（Shuffle）',
  'note.longShort': '長短（四分＋八分）',
  sound: '音色',
  'sound.click': '電子',
  'sound.wood': '木魚',
  'sound.beep': '嗶聲',
  'sound.cowbell': '牛鈴',
  volume: '音量',
  trainer: '加速練習',
  trainerToggle: '加速練習開關',
  trainerShort: '加速',
  trainerStep: '每次調整（BPM）',
  trainerEvery: '每幾小節',
  trainerTarget: '目標速度（BPM）',
  trainerHint: '每隔指定小節，自動朝目標速度調整。',
  trainerRule: '每 {bars} 小節 {step}',
  trainerRuleOne: '每小節 {step}',
  trainerDirection: '加速練習：朝 {target} BPM，{rule}',
  pieces: '曲目',
  pieceSave: '存下目前設定',
  pieceAdd: '新增',
  pieceName: '曲名',
  pieceNameHint: '曲名，或貼上分享連結',
  save: '儲存',
  cancel: '取消',
  pieceUpdate: '更新',
  pieceUpdateLabel: '把「{name}」更新成目前設定',
  piecesEdit: '編輯',
  piecesDone: '完成',
  piecesShare: '分享全部',
  piecesTitle: '節拍器曲目（{n} 首）',
  pieceValues: '{signature}，{bpm} BPM',
  pieceUp: '上移「{name}」',
  pieceDown: '下移「{name}」',
  pieceShare: '分享「{name}」',
  pieceRemove: '刪除「{name}」',
  pieceMoved: '「{name}」移到第 {n} 首',
  pieceRemoved: '已刪除「{name}」',
  undo: '復原',
  linkCopied: '已複製分享連結',
  shareFailed: '無法分享，請再試一次。',
  sharedPiece: '收到曲目「{name}」',
  sharedPieces: '收到 {n} 首曲目',
  addShared: '加入',
  pieceAdded: '已加入曲目清單',
  piecesAdded: '已加入 {n} 首曲目',
  piecesPartly: '已加入 {n}／{total} 首，最多存 {max} 首曲目',
  piecesKnown: '這些曲目都已經在清單裡',
  linkBroken: '分享連結不完整，請對方再傳一次。',
  piecesFull: '最多存 {n} 首曲目',
  piecesNotKept: '瀏覽器不允許儲存，關閉頁面後曲目會消失。',
  privacy: '隱私權與授權',
  noScript: '節拍器要有 JavaScript 才能運作，請在瀏覽器設定裡開啟。',
  updateAvailable: '有新版本可用',
  reload: '重新載入',
  offlineReady: '已可離線使用',
  dismiss: '關閉',
  audioError: '無法啟動音訊，請確認音量或耳機。',
  retry: '重試',
  audioInterrupted: '音訊被系統中斷，已停止播放',
} as const

export type MessageKey = keyof typeof zh

const en: Record<MessageKey, string> = {
  appTitle: 'Metronome',
  pageTitle: 'Free Online Metronome with Conductor Beat Patterns',
  pageDescription:
    'A free online metronome that runs in your browser, with no download or sign-up. Follow the beat from the corner of your eye with a conductor’s beat pattern. Accents, subdivisions, tap tempo, a speed trainer, and it works offline.',
  ogImageAlt: 'Metronome: a conductor’s beat pattern and the tempo mark ♩ = 120',
  featureList: 'Conductor beat patterns, time signatures and compound time, accented and muted beats, subdivisions (eighths, triplets, sixteenths, swing), tap tempo, speed trainer, saved pieces shared as links, works offline, installable',
  otherLanguage: '這個節拍器也有中文版。',
  switchLanguage: '中文',
  install: 'Install app',
  installSteps: 'Tap the browser’s Share button, then “Add to Home Screen”.',
  language: 'Language',
  pattern: 'Beat pattern: the baton moves with the beat',
  play: 'Start',
  stop: 'Stop',
  playTitle: 'Start / stop (Space)',
  tap: 'Tap',
  tapTitle: 'Set the tempo by tapping (T)',
  tempo: 'Tempo',
  tempoValue: '{bpm} BPM, {marking}',
  tempoInput: 'Tempo (BPM)',
  tempoInputTitle: 'Click to type a tempo',
  slower: 'Slower',
  faster: 'Faster',
  slowerTitle: 'Slower (↓, Shift+↓ for 10)',
  fasterTitle: 'Faster (↑, Shift+↑ for 10)',
  beatsGroup: 'Beats in the bar',
  accentHint: 'Tap a number: accent → normal → mute',
  beatLabel: 'Beat {n}: {state}',
  'accent.accent': 'accent',
  'accent.normal': 'normal',
  'accent.mute': 'muted',
  meter: 'Time signature',
  fewerBeats: 'Fewer beats',
  moreBeats: 'More beats',
  'beat.quarter': 'Quarter-note beat',
  'beat.eighth': 'Eighth-note beat',
  'beat.dotted-quarter': 'Dotted-quarter beat',
  'beat.half': 'Half-note beat',
  subdivision: 'Subdivision',
  'note.half': 'Half notes',
  'note.quarter': 'Quarter notes',
  'note.dottedQuarter': 'Dotted quarter notes',
  'note.eighth': 'Eighth notes',
  'note.sixteenth': 'Sixteenth notes',
  'note.thirtySecond': 'Thirty-second notes',
  'note.triplet': 'Triplets',
  'note.swing': 'Swing (shuffle)',
  'note.longShort': 'Long–short (quarter, eighth)',
  sound: 'Sound',
  'sound.click': 'Click',
  'sound.wood': 'Wood block',
  'sound.beep': 'Beep',
  'sound.cowbell': 'Cowbell',
  volume: 'Volume',
  trainer: 'Speed trainer',
  trainerToggle: 'Speed trainer on/off',
  trainerShort: 'Trainer',
  trainerStep: 'Step (BPM)',
  trainerEvery: 'Every (bars)',
  trainerTarget: 'Target (BPM)',
  trainerHint: 'Every few bars, the tempo moves towards the target.',
  trainerRule: '{step} every {bars} bars',
  trainerRuleOne: '{step} every bar',
  trainerDirection: 'Speed trainer: towards {target} BPM, {rule}',
  pieces: 'Pieces',
  pieceSave: 'Save these settings',
  pieceAdd: 'Add',
  pieceName: 'Name of the piece',
  pieceNameHint: 'Name, or paste a shared link',
  save: 'Save',
  cancel: 'Cancel',
  pieceUpdate: 'Update',
  pieceUpdateLabel: 'Update “{name}” with the current settings',
  piecesEdit: 'Edit',
  piecesDone: 'Done',
  piecesShare: 'Share all',
  piecesTitle: 'Metronome pieces ({n})',
  pieceValues: '{signature}, {bpm} BPM',
  pieceUp: 'Move “{name}” up',
  pieceDown: 'Move “{name}” down',
  pieceShare: 'Share “{name}”',
  pieceRemove: 'Delete “{name}”',
  pieceMoved: '“{name}” is now number {n}',
  pieceRemoved: 'Deleted “{name}”',
  undo: 'Undo',
  linkCopied: 'Link copied',
  shareFailed: 'Couldn’t share. Please try again.',
  sharedPiece: 'You’ve been sent “{name}”',
  sharedPieces: 'You’ve been sent {n} pieces',
  addShared: 'Add',
  pieceAdded: 'Added to your pieces',
  piecesAdded: 'Added {n} pieces',
  piecesPartly: 'Added {n} of {total}. You can keep up to {max} pieces.',
  piecesKnown: 'These pieces are already in your list.',
  linkBroken: 'This link is incomplete. Ask for it to be sent again.',
  piecesFull: 'You can keep up to {n} pieces.',
  piecesNotKept: 'This browser won’t let the site save. Your pieces go when you close the page.',
  privacy: 'Privacy and licences',
  noScript: 'The metronome needs JavaScript. Please turn it on in your browser’s settings.',
  updateAvailable: 'A new version is available',
  reload: 'Reload',
  offlineReady: 'Ready to work offline',
  dismiss: 'Dismiss',
  audioError: 'Couldn’t start audio. Check volume or headphones.',
  retry: 'Retry',
  audioInterrupted: 'Audio was interrupted, so playback stopped.',
}

export const LANGUAGES = ['zh-Hant', 'en'] as const
export type Language = (typeof LANGUAGES)[number]

const MESSAGES: Record<Language, Record<MessageKey, string>> = { 'zh-Hant': zh, en }

/** Every string of one language; the build uses it to write each language's page. */
export function messagesFor(language: Language): Readonly<Record<MessageKey, string>> {
  return MESSAGES[language]
}

/** The browser's first preference decides: any Chinese locale gets Traditional Chinese. */
export function detectLanguage(preferred: readonly string[]): Language {
  return (preferred[0] ?? '').toLowerCase().startsWith('zh') ? 'zh-Hant' : 'en'
}

/** The browser's language preference, as one of ours. */
export function browserLanguage(): Language {
  return detectLanguage(navigator.languages?.length ? navigator.languages : [navigator.language ?? ''])
}

/** An explicit choice wins; otherwise the language of the page (its URL) is used. */
export function resolveLanguage(preference: LanguagePreference, page: Language): Language {
  return preference === 'auto' ? page : preference
}

// Set from the page at startup; nothing here reads the browser at import time, so the build can use
// this module too.
let current: Language = 'zh-Hant'
let messages: Record<MessageKey, string> = MESSAGES[current]

export function setLanguage(language: Language): void {
  current = language
  messages = MESSAGES[language]
}

export function currentLanguage(): Language {
  return current
}

export function t(key: MessageKey, vars: Record<string, string | number> = {}): string {
  return messages[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}

/**
 * Fill static markup: `data-i18n` sets the text, `data-i18n-label` the aria-label and
 * `data-i18n-title` the tooltip.
 */
export function translatePage(root: ParentNode = document): void {
  document.documentElement.lang = current
  document.title = t('pageTitle')
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('pageDescription'))
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', t('appTitle'))
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as MessageKey)
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-label]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel as MessageKey))
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-title]')) {
    el.title = t(el.dataset.i18nTitle as MessageKey)
  }
}
