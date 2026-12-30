import { useLocale } from './locales'
import wordmarkEn from '../assets/brand/wordmark-en.png'
import wordmarkKo from '../assets/brand/wordmark-ko.png'

export default function BrandWordmark({ alt = '' }: { alt?: string }) {
  const korean = useLocale() === 'ko'
  return <img className="brand-wordmark" src={korean ? wordmarkKo : wordmarkEn} width={korean ? 669 : 797} height={160} alt={alt} />
}
