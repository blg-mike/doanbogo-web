import { t } from './locales/index'
import type { LocaleKey } from './locales/index'
import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Ruler, FileText, FolderOpen, Grid3X3, MoreHorizontal } from 'lucide-react'
import WorkspaceLanguageSelect from './WorkspaceLanguageSelect'
import { useLocale } from './locales'
import { openAnalyticsSettings } from './analytics'
import yyLogo from '../assets/brand/logo.png'
import yarnGiftIcon from '../assets/viewer/yarn-gift-icon.png'

export type AppSection = 'projects' | 'reports' | 'patterns' | 'gaugebook'

const links: { to: string; label: LocaleKey | '게이지북'; icon: typeof FolderOpen; section: AppSection }[] = [
  { to: '/projects', label: '프로젝트', icon: FolderOpen, section: 'projects' },
  { to: '/reports', label: '보고서', icon: FileText, section: 'reports' },
  { to: '/gaugebook', label: '게이지북', icon: Ruler, section: 'gaugebook' },
  { to: '/charts/new', label: '패턴 만들기', icon: Grid3X3, section: 'patterns' },
] as const

const homepageHref = import.meta.env.DEV ? '/homepage/' : '/'

const analyticsSettingsLabels: Record<string, string> = { ko: '분석 설정', en: 'Analytics settings', ja: '分析設定', de: 'Analyse-Einstellungen', da: 'Analyseindstillinger', nb: 'Analyseinnstillinger', fi: 'Analytiikka-asetukset' }

function AnalyticsSettingsButton({ className }: { className: string }) {
  const locale = useLocale()
  return <button className={className} type="button" data-analytics-settings hidden onClick={openAnalyticsSettings}>{analyticsSettingsLabels[locale]}</button>
}

function CoffeeSupportLink({ className }: { className: string }) {
  const label = t('실 한 볼 선물하기')
  return <a className={className} href="https://buymeacoffee.com/knitpeek" target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
    <img className="app-support-icon" src={yarnGiftIcon} alt="" aria-hidden="true" />
    <span className="app-support-label">{label}</span>
  </a>
}

export default function AppNavigation({ active }: { active: AppSection }) {
  const locale = useLocale()
  const gaugeLabel = {ko:'게이지북',en:'Gaugebook',ja:'ゲージ記録',de:'Maschenproben',da:'Strikkeprøver',nb:'Strikkeprøver',fi:'Mallitilkut'}[locale]
  return <>
    <aside className="app-sidebar" aria-label={t("주 메뉴")}>
      <a href={homepageHref} className="app-sidebar-brand" aria-label={t("도안보고 홈")}><img src={yyLogo} alt="" /><strong>{t("도안보고")}</strong></a>
      <nav>{links.map(({ to, label, icon: Icon, section }) => <NavLink key={to} to={to} className={active === section ? 'active' : ''}><Icon size={18} /><span>{label === '게이지북' ? gaugeLabel : t(label)}</span></NavLink>)}</nav>
      <div className="app-sidebar-footer"><small>{t("나의 뜨개 작업을")}<br />{t("한곳에서 관리해요.")}</small><WorkspaceLanguageSelect className="app-sidebar-language" /><CoffeeSupportLink className="app-sidebar-coffee" /><AnalyticsSettingsButton className="app-sidebar-analytics" /></div>
    </aside>
    <nav className="app-mobile-nav" aria-label={t("주 메뉴")}>
      {links.map(({ to, label, icon: Icon, section }) => {
        const text = label === '게이지북' ? gaugeLabel : t(label)
        return <NavLink key={to} to={to} className={active === section ? 'active' : ''} aria-label={text} title={text}><Icon size={22} aria-hidden="true" /><span className="app-mobile-nav-label">{text}</span></NavLink>
      })}
      <MobileMoreMenu />
    </nav>
  </>
}

// 모바일 하단 탭은 아이콘만 두고, 언어·후원·분석 설정은 더보기 시트로 모은다.
function MobileMoreMenu() {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Node
      if (!sheetRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointer, true)
    window.addEventListener('keydown', handleKey, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointer, true)
      window.removeEventListener('keydown', handleKey, true)
    }
  }, [open])
  const label = t('더보기')
  return <>
    <button ref={buttonRef} type="button" className={'app-mobile-more' + (open ? ' active' : '')} aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}><MoreHorizontal size={22} aria-hidden="true" /></button>
    {open && <div ref={sheetRef} className="app-mobile-more-sheet" role="dialog" aria-label={label}>
      <div className="app-mobile-language"><WorkspaceLanguageSelect /></div>
      <CoffeeSupportLink className="app-mobile-coffee" />
      <AnalyticsSettingsButton className="app-mobile-analytics" />
    </div>}
  </>
}
