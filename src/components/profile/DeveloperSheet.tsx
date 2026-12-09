import { Bot, Code2, Globe, LayoutGrid, Phone, Send, Smartphone, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { usePresence } from '../../hooks/use-presence'
import { useI18n } from '../../i18n'
import { hapticSelection, openExternalLink } from '../../utils/telegram'

/** Dasturchi (Abubakr) — profil → «Dasturchi haqida». */
const DEVELOPER = {
  phone: '+998 97 400 98 77',
  telegram: 'for_name',
}

type Props = { open: boolean; onClose: () => void }

const SERVICES = [
  { icon: Bot, uz: 'Telegram bot', ru: 'Telegram-бот' },
  { icon: Smartphone, uz: 'Mobil ilova', ru: 'Мобильное приложение' },
  { icon: Globe, uz: 'Veb-sayt', ru: 'Веб-сайт' },
  { icon: LayoutGrid, uz: 'SaaS va CRM', ru: 'SaaS и CRM' },
]

/**
 * Pastdan chiqadigan oyna: kim qilgan, qanday tizimlar quriladi,
 * qo'ng'iroq va Telegram tugmalari. Uslub — crt-sheet (CourierRatingSheet).
 */
export function DeveloperSheet({ open, onClose }: Props) {
  const { lang } = useI18n()
  const { mounted, leaving } = usePresence(open, 260)
  if (!mounted) return null
  const ru = lang === 'ru'

  // Portal + yuqori z-index: pastki menyu (bottom nav) oyna ustiga chiqmasin
  return createPortal(
    <div className={'crt-overlay ' + (leaving ? 'leaving' : '')} style={{ zIndex: 200 }} onClick={onClose}>
      <div
        className={'crt-sheet ' + (leaving ? 'leaving' : '')}
        style={{ position: 'relative', minHeight: 0 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dev-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="crt-grip" />
        <button
          onClick={onClose}
          aria-label={ru ? 'Закрыть' : 'Yopish'}
          className="absolute right-4 top-4 grid size-9 place-items-center rounded-full transition active:scale-95"
          style={{ background: 'var(--brand-soft)', color: 'var(--muted)' }}
        >
          <X size={18} />
        </button>

        <div className="flex flex-col items-center text-center">
          <span
            className="grid size-16 place-items-center rounded-2xl"
            style={{ background: 'linear-gradient(135deg, #0a7a3d 0%, #04331c 100%)', color: 'white' }}
          >
            <Code2 size={30} />
          </span>
          <b id="dev-sheet-title" className="mt-3 block text-xl font-extrabold" style={{ color: 'var(--ink)' }}>
            {ru ? 'О разработчике' : 'Dasturchi haqida'}
          </b>
          <span className="mt-1 block max-w-[20rem] text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
            {ru
              ? 'Этот магазин сделан нами. Создадим и для вас систему любого типа — под ключ.'
              : "Bu do'konni biz yaratganmiz. Sizga ham istalgan turdagi tizimni noldan qurib beramiz."}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          {SERVICES.map(({ icon: Icon, uz, ru: ruText }) => (
            <div
              key={uz}
              className="flex items-center gap-2.5 rounded-2xl border p-3"
              style={{ borderColor: 'var(--line)', background: 'var(--surface)' }}
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl"
                style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
              >
                <Icon size={18} />
              </span>
              <span className="text-left text-[13px] font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                {ru ? ruText : uz}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
          {ru
            ? 'Онлайн-магазины, боты с оплатой, админ-панели, интеграции и автоматизация бизнеса.'
            : "Onlayn do'konlar, to'lovli botlar, admin panellar, integratsiyalar va biznesni avtomatlashtirish."}
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={() => { hapticSelection(); openExternalLink(`https://t.me/${DEVELOPER.telegram}`) }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm transition active:scale-[0.98]"
            style={{ background: '#229ED9', color: '#fff', fontWeight: 800 }}
          >
            <Send size={18} />
            {ru ? `Написать в Telegram · @${DEVELOPER.telegram}` : `Telegramda yozish · @${DEVELOPER.telegram}`}
          </button>
          <a
            href={`tel:${DEVELOPER.phone.replace(/\s/g, '')}`}
            onClick={() => hapticSelection()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border py-3.5 text-sm font-extrabold transition active:scale-[0.98]"
            style={{ borderColor: 'var(--line)', background: 'var(--surface)', color: 'var(--ink)', textDecoration: 'none' }}
          >
            <Phone size={18} style={{ color: 'var(--brand)' }} />
            {DEVELOPER.phone}
          </a>
        </div>
      </div>
    </div>,
    document.body,
  )
}
