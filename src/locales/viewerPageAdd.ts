import type { LocaleKey } from './ko'

/** Viewer 썸네일 레일의 페이지 추가(사진·PDF) 문구. 한국어 원문은 ko.ts에 합친다. */
export const viewerPageAddKo = {
  '페이지 추가': '페이지 추가',
  '사진·PDF': '사진·PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': '사진·PDF를 마지막 페이지 뒤에 추가',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'PDF 페이지 준비 중 {page}/{total}: {name}',
  '페이지 저장 중…': '페이지 저장 중…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': '한 번에 최대 {count}페이지까지 추가할 수 있어요.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.',
  '추가 페이지 삭제': '추가 페이지 삭제',
  '{page}페이지': '{page}페이지',
  '마지막으로 추가한 {page}페이지를 삭제': '마지막으로 추가한 {page}페이지를 삭제',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.',
  '삭제': '삭제',
  '취소': '취소',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.',
} as const

type Messages = Record<keyof typeof viewerPageAddKo, string>

const en: Messages = {
  '페이지 추가': 'Add pages',
  '사진·PDF': 'Photos · PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': 'Add photos or PDFs after the last page',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'Preparing PDF page {page}/{total}: {name}',
  '페이지 저장 중…': 'Saving pages…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': 'You can add up to {count} pages at a time.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'Could not read the PDF "{name}". Check that it is not password-protected.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': 'Not enough storage to add the pages. The document is unchanged.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Could not add the pages. The document is unchanged. Please try again.',
  '추가 페이지 삭제': 'Delete added page',
  '{page}페이지': 'Page {page}',
  '마지막으로 추가한 {page}페이지를 삭제': 'Delete added page {page}',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': 'Delete page {page}? Its notes, progress lines and bookmark are removed too.',
  '삭제': 'Delete',
  '취소': 'Cancel',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Could not delete the page. The document is unchanged. Try again.',
}

const ja: Messages = {
  '페이지 추가': 'ページを追加',
  '사진·PDF': '写真・PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': '最後のページの後に写真・PDFを追加',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'PDFページを準備中 {page}/{total}: {name}',
  '페이지 저장 중…': 'ページを保存中…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': '一度に追加できるのは最大{count}ページです。',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'PDF「{name}」を読み込めませんでした。パスワードのないPDFか確認してください。',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': '保存容量が不足しているためページを追加できませんでした。文書は変更されていません。',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'ページを追加できませんでした。文書は変更されていません。もう一度お試しください。',
  '추가 페이지 삭제': '追加ページを削除',
  '{page}페이지': '{page}ページ',
  '마지막으로 추가한 {page}페이지를 삭제': '最後に追加した{page}ページを削除',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': '{page}ページを削除しますか？このページの書き込み・進行線・しおりも消えます。',
  '삭제': '削除',
  '취소': 'キャンセル',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'ページを削除できませんでした。文書はそのままです。もう一度お試しください。',
}

const de: Messages = {
  '페이지 추가': 'Seiten hinzufügen',
  '사진·PDF': 'Fotos · PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': 'Fotos oder PDFs nach der letzten Seite hinzufügen',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'PDF-Seite wird vorbereitet {page}/{total}: {name}',
  '페이지 저장 중…': 'Seiten werden gespeichert…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': 'Du kannst höchstens {count} Seiten auf einmal hinzufügen.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'Das PDF „{name}“ konnte nicht gelesen werden. Prüfe, ob es kein Passwort hat.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': 'Nicht genug Speicherplatz zum Hinzufügen. Das Dokument bleibt unverändert.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Die Seiten konnten nicht hinzugefügt werden. Das Dokument bleibt unverändert. Bitte versuche es erneut.',
  '추가 페이지 삭제': 'Hinzugefügte Seite löschen',
  '{page}페이지': 'Seite {page}',
  '마지막으로 추가한 {page}페이지를 삭제': 'Hinzugefügte Seite {page} löschen',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': 'Seite {page} löschen? Notizen, Fortschrittslinien und Lesezeichen dieser Seite werden ebenfalls entfernt.',
  '삭제': 'Löschen',
  '취소': 'Abbrechen',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Die Seite konnte nicht gelöscht werden. Das Dokument bleibt unverändert. Bitte erneut versuchen.',
}

const da: Messages = {
  '페이지 추가': 'Tilføj sider',
  '사진·PDF': 'Fotos · PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': 'Tilføj fotos eller PDF’er efter sidste side',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'Forbereder PDF-side {page}/{total}: {name}',
  '페이지 저장 중…': 'Gemmer sider…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': 'Du kan højst tilføje {count} sider ad gangen.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'PDF’en "{name}" kunne ikke læses. Tjek, at den ikke er beskyttet med adgangskode.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': 'Der er ikke plads nok til at tilføje siderne. Dokumentet er uændret.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Siderne kunne ikke tilføjes. Dokumentet er uændret. Prøv igen.',
  '추가 페이지 삭제': 'Slet tilføjet side',
  '{page}페이지': 'Side {page}',
  '마지막으로 추가한 {page}페이지를 삭제': 'Slet tilføjet side {page}',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': 'Vil du slette side {page}? Noter, fremdriftslinjer og bogmærke på siden slettes også.',
  '삭제': 'Slet',
  '취소': 'Annuller',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Siden kunne ikke slettes. Dokumentet er uændret. Prøv igen.',
}

const nb: Messages = {
  '페이지 추가': 'Legg til sider',
  '사진·PDF': 'Bilder · PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': 'Legg til bilder eller PDF-er etter siste side',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'Klargjør PDF-side {page}/{total}: {name}',
  '페이지 저장 중…': 'Lagrer sider…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': 'Du kan legge til maks {count} sider om gangen.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'Kunne ikke lese PDF-en «{name}». Sjekk at den ikke er passordbeskyttet.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': 'Ikke nok lagringsplass til å legge til sidene. Dokumentet er uendret.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Kunne ikke legge til sidene. Dokumentet er uendret. Prøv igjen.',
  '추가 페이지 삭제': 'Slett lagt til side',
  '{page}페이지': 'Side {page}',
  '마지막으로 추가한 {page}페이지를 삭제': 'Slett lagt til side {page}',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': 'Vil du slette side {page}? Notater, fremdriftslinjer og bokmerke på siden slettes også.',
  '삭제': 'Slett',
  '취소': 'Avbryt',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Kunne ikke slette siden. Dokumentet er uendret. Prøv igjen.',
}

const fi: Messages = {
  '페이지 추가': 'Lisää sivuja',
  '사진·PDF': 'Kuvat · PDF',
  '사진·PDF를 마지막 페이지 뒤에 추가': 'Lisää kuvia tai PDF-tiedostoja viimeisen sivun jälkeen',
  'PDF 페이지 준비 중 {page}/{total}: {name}': 'Valmistellaan PDF-sivua {page}/{total}: {name}',
  '페이지 저장 중…': 'Tallennetaan sivuja…',
  '한 번에 최대 {count}페이지까지 추가할 수 있어요.': 'Voit lisätä kerralla enintään {count} sivua.',
  'PDF "{name}"를 읽지 못했어요. 암호가 없는 PDF인지 확인해 주세요.': 'PDF-tiedostoa "{name}" ei voitu lukea. Tarkista, ettei se ole salasanasuojattu.',
  '저장 공간이 부족해 페이지를 추가하지 못했어요. 문서는 그대로예요.': 'Tallennustila ei riitä sivujen lisäämiseen. Asiakirja on ennallaan.',
  '페이지를 추가하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Sivuja ei voitu lisätä. Asiakirja on ennallaan. Yritä uudelleen.',
  '추가 페이지 삭제': 'Poista lisätty sivu',
  '{page}페이지': 'Sivu {page}',
  '마지막으로 추가한 {page}페이지를 삭제': 'Poista lisätty sivu {page}',
  '{page}페이지를 삭제할까요? 이 페이지의 필기·진행선·북마크도 함께 지워져요.': 'Poistetaanko sivu {page}? Sivun merkinnät, etenemisviivat ja kirjanmerkki poistetaan myös.',
  '삭제': 'Poista',
  '취소': 'Peruuta',
  '페이지를 삭제하지 못했어요. 문서는 그대로예요. 다시 시도해 주세요.': 'Sivun poistaminen epäonnistui. Asiakirja on ennallaan. Yritä uudelleen.',
}

export const viewerPageAddTranslations: Record<'en' | 'ja' | 'de' | 'da' | 'nb' | 'fi', Partial<Record<LocaleKey, string>>> = { en, ja, de, da, nb, fi }
