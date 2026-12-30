/**
 * Yangi yil dam olish kunlari haqidagi xabar (Abubakr, 2026-12-30).
 * 4-yanvardan boshlab (Toshkent vaqti) o'zi chiqmay qoladi.
 */
const HOLIDAY_NOTICE_UNTIL = Date.parse('2027-01-04T00:00:00+05:00')

/** Ilova shuncha vaqt fonda turib qaytsa — yangi kirish hisoblanadi. */
const RETURN_AFTER_MS = 60_000

export const holidayNoticeActive = () => Date.now() < HOLIDAY_NOTICE_UNTIL

/** Yig'ib qo'yilgan ilovaga qaytish: Telegram uni qayta yuklamaydi. */
export function watchNoticeReturns(onReturn: () => void): () => void {
  let hiddenAt = 0
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    if (hiddenAt && Date.now() - hiddenAt >= RETURN_AFTER_MS) onReturn()
    hiddenAt = 0
  }
  document.addEventListener('visibilitychange', onVisibility)
  return () => document.removeEventListener('visibilitychange', onVisibility)
}
