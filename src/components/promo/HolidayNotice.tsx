import { CalendarDays, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { usePresence } from '../../hooks/use-presence'
import { useI18n } from '../../i18n'
import { hapticSelection } from '../../utils/telegram'

type Props = { open: boolean; onClose: () => void }

const TEXT = {
  uz: {
    title: 'Hurmatli xaridorlar!',
    before: 'Sizga ma’lum qilamizki, Yangi yil bayrami munosabati bilan ',
    dates: '2026-yil 31-\u2060dekabr hamda 2027-yil 1, 2 va 3-\u2060yanvar',
    after: ' kunlari kompaniyamizda dam olish kunlari hisoblanadi.',
    plan: 'Shu munosabat bilan buyurtmalarni oldindan rejalashtirishingizni so‘raymiz.',
    resume: '4-yanvardan boshlab faoliyatimiz odatiy tartibda davom etadi.',
    ok: 'Tushundim',
    close: 'Yopish',
  },
  ru: {
    title: 'Уважаемые покупатели!',
    before: 'Сообщаем вам, что в связи с празднованием Нового года ',
    dates: '31 декабря 2026 года, а также 1, 2 и 3 января 2027 года',
    after: ' в нашей компании выходные дни.',
    plan: 'В связи с этим просим вас планировать заказы заранее.',
    resume: 'С 4 января мы продолжим работу в обычном режиме.',
    ok: 'Понятно',
    close: 'Закрыть',
  },
}

/** Har kirishda chiqadigan xabar oynasi. Fonga bosish yopmaydi — × yoki «Tushundim». */
export function HolidayNotice({ open, onClose }: Props) {
  const { lang } = useI18n()
  const { mounted, leaving } = usePresence(open, 240)
  if (!mounted) return null
  const text = lang === 'ru' ? TEXT.ru : TEXT.uz
  const close = () => {
    onClose()
    hapticSelection()
  }

  return createPortal(
    <div
      className={'crt-overlay ' + (leaving ? 'leaving' : '')}
      style={{ zIndex: 200, alignItems: 'center', padding: '1.25rem' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="holiday-notice-title"
        className="relative w-full overflow-y-auto rounded-3xl p-6 text-center"
        style={{ maxWidth: 400, maxHeight: '100%', background: 'var(--surface)', boxShadow: 'var(--shadow-lg)' }}
      >
        <button
          onClick={close}
          aria-label={text.close}
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-full transition active:scale-95"
          style={{ background: 'var(--brand-soft)', color: 'var(--ink)' }}
        >
          <X size={20} />
        </button>

        <span
          className="mx-auto mt-2 grid size-16 place-items-center rounded-2xl"
          style={{ background: 'var(--brand-soft)', color: 'var(--brand)' }}
        >
          <CalendarDays size={30} />
        </span>
        <h2 id="holiday-notice-title" className="mt-4 text-xl font-extrabold" style={{ color: 'var(--ink)' }}>
          {text.title}
        </h2>
        <div className="mt-3 flex flex-col gap-3 text-[15px] leading-relaxed" style={{ color: 'var(--ink)' }}>
          <p>{text.before}<b>{text.dates}</b>{text.after}</p>
          <p>{text.plan}</p>
          <p>{text.resume}</p>
        </div>
        <button
          onClick={close}
          className="mt-6 w-full rounded-2xl py-3.5 text-base transition active:scale-[0.98]"
          style={{ background: '#0a7a3d', color: '#fff', fontWeight: 800 }}
        >
          {text.ok}
        </button>
      </div>
    </div>,
    document.body,
  )
}
