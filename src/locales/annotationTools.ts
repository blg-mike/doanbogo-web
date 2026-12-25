import type { LocaleKey } from './ko'

/** 필기 도구(직선 보정·지우개 전환·색 직접 선택) 문구. 한국어 원문은 ko.ts에 합친다. */
export const annotationToolsKo = {
  '색상 직접 선택': '색상 직접 선택',
  '최근 색상 {color}': '최근 색상 {color}',
  '이전 도구로 돌아가기': '이전 도구로 돌아가기',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.',
} as const

type Messages = Record<keyof typeof annotationToolsKo, string>

const en: Messages = {
  '색상 직접 선택': 'Choose a custom color',
  '최근 색상 {color}': 'Recent color {color}',
  '이전 도구로 돌아가기': 'Back to the previous tool',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': 'Draw a line and hold still for a moment to straighten it.',
}

const ja: Messages = {
  '색상 직접 선택': '色を自分で選ぶ',
  '최근 색상 {color}': '最近使った色 {color}',
  '이전 도구로 돌아가기': '前のツールに戻る',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': '線を引いて少し止めると、まっすぐな直線になります。',
}

const de: Messages = {
  '색상 직접 선택': 'Eigene Farbe wählen',
  '최근 색상 {color}': 'Zuletzt verwendete Farbe {color}',
  '이전 도구로 돌아가기': 'Zurück zum vorherigen Werkzeug',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': 'Linie zeichnen und kurz stillhalten, dann wird sie gerade.',
}

const da: Messages = {
  '색상 직접 선택': 'Vælg din egen farve',
  '최근 색상 {color}': 'Seneste farve {color}',
  '이전 도구로 돌아가기': 'Tilbage til forrige værktøj',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': 'Tegn en streg og hold stille et øjeblik, så bliver den lige.',
}

const nb: Messages = {
  '색상 직접 선택': 'Velg egen farge',
  '최근 색상 {color}': 'Nylig farge {color}',
  '이전 도구로 돌아가기': 'Tilbake til forrige verktøy',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': 'Tegn en strek og hold stille et øyeblikk, så blir den rett.',
}

const fi: Messages = {
  '색상 직접 선택': 'Valitse oma väri',
  '최근 색상 {color}': 'Viimeksi käytetty väri {color}',
  '이전 도구로 돌아가기': 'Takaisin edelliseen työkaluun',
  '선을 긋고 잠깐 멈추면 반듯한 직선이 돼요.': 'Piirrä viiva ja pidä hetki paikallaan, niin se suoristuu.',
}

export const annotationToolsTranslations: Record<'en' | 'ja' | 'de' | 'da' | 'nb' | 'fi', Partial<Record<LocaleKey, string>>> = { en, ja, de, da, nb, fi }
