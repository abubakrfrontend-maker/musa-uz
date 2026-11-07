import { adminDb } from '../firebase-admin.js'
import type { Staff } from '../admin-auth.js'
import { escapeHtml, sendMessage } from '../telegram.js'
import { userLang, type Lang } from '../i18n.js'

/**
 * Bonus karta (hamyon): mijozning bonus balansi.
 *
 * Balans — `users/{id}.walletBalance` (mijoz o'qiydi, yoza OLMAYDI:
 * firestore.rules faqat ism/telefon/manzil/savatni ochadi). Buyurtmada
 * «Bonus kartadan ishlatish» yoqilsa server (api/orders.ts) balansdan
 * `perOrderMax` gacha ayiradi — buyurtma bilan bitta tranzaksiyada.
 * Buyurtma bekor bo'lsa — summa qaytadi (refundWallet, bir marta).
 *
 * Admin: hammaga yoki bitta mijozga summa tashlaydi (wallet_grants, wallet_tx).
 * Yangi mijoz ilovani birinchi ochganda `welcomeAmount` oladi (api/auth.ts).
 *
 * Shartlar (Abubakr, 2026-11-07): bonus tushgandan `validDays` (30) kun amal
 * qiladi (`users.walletExpiresAt`), faqat `minOrder` (200 000) dan katta
 * buyurtmada ishlatiladi. Muddati o'tgan qoldiq keyingi tashlashda qo'shilmaydi.
 */

export type WalletSettings = { enabled: boolean; perOrderMax: number; welcomeAmount: number; minOrder: number; validDays: number }
export const WALLET_DEFAULTS: WalletSettings = { enabled: true, perOrderMax: 15000, welcomeAmount: 0, minOrder: 200000, validDays: 30 }
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_AMOUNT = 10_000_000

const money = (v: unknown, fallback: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? n : fallback
}

export function readWalletSettings(data: FirebaseFirestore.DocumentData | undefined): WalletSettings {
  return {
    enabled: data?.enabled !== false,
    perOrderMax: money(data?.perOrderMax, WALLET_DEFAULTS.perOrderMax),
    welcomeAmount: money(data?.welcomeAmount, WALLET_DEFAULTS.welcomeAmount),
    minOrder: money(data?.minOrder, WALLET_DEFAULTS.minOrder),
    validDays: Math.min(366, Math.max(1, Math.round(Number(data?.validDays)) || WALLET_DEFAULTS.validDays)),
  }
}

/** Bonus hali amal qiladimi (muddat yozilmagan bo'lsa — ha). */
export function walletLive(user: FirebaseFirestore.DocumentData | undefined, now = Date.now()): boolean {
  const expires = Date.parse(String(user?.walletExpiresAt ?? ''))
  return !Number.isFinite(expires) || expires > now
}

/** Yangi tushgan bonus muddati: hozirdan `validDays` kun. */
const expiryFrom = (settings: WalletSettings, now = Date.now()) => new Date(now + settings.validDays * DAY_MS).toISOString()

/** Amaldagi balans: muddati o'tgan bo'lsa — 0. */
const liveBalance = (user: FirebaseFirestore.DocumentData | undefined) =>
  walletLive(user) ? Number(user?.walletBalance) || 0 : 0

/** Bitta buyurtmada hamyondan ishlatiladigan summa. */
export function walletUse(balance: number, payable: number, settings: WalletSettings): number {
  if (!settings.enabled) return 0
  return Math.max(0, Math.floor(Math.min(Number(balance) || 0, settings.perOrderMax, Number(payable) || 0)))
}

const som = (n: number) => `${Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ')} so‘m`

/** Bekor qilingan buyurtma — ishlatilgan bonus qaytadi (bir marta). */
export async function refundWallet(orderId: string): Promise<number> {
  try {
    const db = await adminDb()
    return await db.runTransaction(async (tx) => {
      const ref = db.collection('orders').doc(orderId)
      const snap = await tx.get(ref)
      const order = snap.data()
      const used = Math.round(Number(order?.walletUsed) || 0)
      if (!order || used <= 0 || order.walletRefundedAt || !order.userId) return 0
      const userRef = db.collection('users').doc(String(order.userId))
      const user = await tx.get(userRef)
      const balance = (Number(user.data()?.walletBalance) || 0) + used
      const at = new Date().toISOString()
      tx.set(userRef, { walletBalance: balance }, { merge: true })
      tx.update(ref, { walletRefundedAt: at })
      tx.set(db.collection('wallet_tx').doc(), { userId: String(order.userId), amount: used, type: 'refund', orderId, at, balanceAfter: balance })
      return used
    })
  } catch (error) {
    console.error('[wallet] qaytarilmadi:', orderId, error)
    return 0
  }
}

/** Yangi mijoz — ilovani birinchi ochganda bonus (api/auth.ts). */
export async function welcomeWallet(uid: string): Promise<void> {
  try {
    const db = await adminDb()
    const settings = readWalletSettings((await db.collection('settings').doc('wallet').get()).data())
    const ref = db.collection('users').doc(uid)
    await db.runTransaction(async (tx) => {
      const user = (await tx.get(ref)).data() ?? {}
      if (user.walletInit) return
      const amount = settings.enabled ? settings.welcomeAmount : 0
      const balance = liveBalance(user) + amount
      tx.set(ref, { walletInit: true, ...(amount > 0 ? { walletBalance: balance, walletExpiresAt: expiryFrom(settings) } : {}) }, { merge: true })
      if (amount > 0) {
        tx.set(db.collection('wallet_tx').doc(), { userId: uid, amount, type: 'welcome', at: new Date().toISOString(), balanceAfter: balance })
      }
    })
  } catch (error) {
    console.error('[wallet] xush kelibsiz bonusi yozilmadi:', error)
  }
}

// ── Admin ────────────────────────────────────────────────────

export async function walletGet() {
  const db = await adminDb()
  const [settings, grants, txs] = await Promise.all([
    db.collection('settings').doc('wallet').get(),
    db.collection('wallet_grants').orderBy('at', 'desc').limit(20).get(),
    db.collection('wallet_tx').orderBy('at', 'desc').limit(40).get(),
  ])
  return {
    settings: readWalletSettings(settings.data()),
    grants: grants.docs.map((d) => ({ id: d.id, ...d.data() })),
    recent: txs.docs.map((d) => ({ id: d.id, ...d.data() })),
  }
}

export async function walletSave(actor: Staff, body: Record<string, unknown>) {
  const perOrderMax = money(body.perOrderMax, -1)
  const welcomeAmount = money(body.welcomeAmount, -1)
  if (perOrderMax < 1000) throw new Error('Bitta buyurtmaga kamida 1 000 so‘m bo‘lsin')
  if (welcomeAmount < 0) throw new Error('Yangi mijoz bonusi noto‘g‘ri')
  const minOrder = money(body.minOrder, -1)
  if (minOrder < 0) throw new Error('Minimal buyurtma summasi noto‘g‘ri')
  const validDays = Math.round(Number(body.validDays))
  if (!Number.isFinite(validDays) || validDays < 1 || validDays > 366) throw new Error('Amal qilish muddati 1–366 kun bo‘lsin')
  const settings: WalletSettings = { enabled: body.enabled !== false, perOrderMax, welcomeAmount, minOrder, validDays }
  const db = await adminDb()
  await db.collection('settings').doc('wallet').set({ ...settings, updatedAt: new Date().toISOString(), updatedBy: actor.name || actor.email })
  return { ok: true, settings }
}

/** Hammaga (kuryerlardan tashqari) summa tashlash. */
export async function walletGrantAll(actor: Staff, body: Record<string, unknown>) {
  const amount = money(body.amount, 0)
  if (amount < 1000) throw new Error('Summa kamida 1 000 so‘m bo‘lsin')
  const note = String(body.note ?? '').trim().slice(0, 200)
  const db = await adminDb()
  const { FieldValue } = await import('firebase-admin/firestore')
  const settings = readWalletSettings((await db.collection('settings').doc('wallet').get()).data())
  const at = new Date().toISOString()
  const walletExpiresAt = expiryFrom(settings)
  let count = 0
  let last: FirebaseFirestore.QueryDocumentSnapshot | null = null
  for (;;) {
    let q = db.collection('users').orderBy('__name__').limit(400)
    if (last) q = q.startAfter(last)
    const page = await q.get()
    if (page.empty) break
    const batch = db.batch()
    let n = 0
    for (const doc of page.docs) {
      if (doc.data()?.courier === true) continue
      // walletInit — keyin ilovani ochganda «yangi mijoz» bonusi ikkinchi marta tushmasin.
      // Muddati o'tgan qoldiq qo'shilmaydi — yangi summa noldan.
      const live = walletLive(doc.data())
      batch.set(doc.ref, {
        walletBalance: live ? FieldValue.increment(amount) : amount,
        walletExpiresAt,
        walletInit: true,
      }, { merge: true })
      n++
    }
    if (n) await batch.commit()
    count += n
    last = page.docs[page.docs.length - 1]
    if (page.size < 400) break
  }
  await db.collection('wallet_grants').add({ amount, note, count, by: actor.name || actor.email, at, expiresAt: walletExpiresAt })
  return { ok: true, count, amount, expiresAt: walletExpiresAt }
}

const NOTIFY: Record<Lang, (amount: string, balance: string, until: string) => string> = {
  uz: (a, b, u) => `💳 <b>Bonus kartangizga ${a} tushdi!</b>\n\nBalans: <b>${b}</b> · ${u} gacha amal qiladi\nBuyurtma berishda «Bonus kartadan ishlatish» ni yoqing 🛒`,
  ru: (a, b, u) => `💳 <b>На вашу бонусную карту зачислено ${a}!</b>\n\nБаланс: <b>${b}</b> · действует до ${u}\nПри заказе включите «Оплатить бонусами» 🛒`,
}
const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' })

/** Bitta mijozni topish: Telegram ID yoki @username. */
async function findUser(raw: unknown) {
  const value = String(raw ?? '').trim().replace(/^@/, '')
  if (!value) throw new Error('Mijoz ID yoki @username kiriting')
  const db = await adminDb()
  if (/^\d{3,20}$/.test(value)) {
    const snap = await db.collection('users').doc(value).get()
    if (snap.exists) return snap
  }
  const byName = await db.collection('users').where('username', '==', value).limit(1).get()
  if (!byName.empty) return byName.docs[0]
  throw new Error('Mijoz topilmadi')
}

export async function walletLookup(body: Record<string, unknown>) {
  const snap = await findUser(body.user)
  const db = await adminDb()
  const u = snap.data() ?? {}
  const txs = await db.collection('wallet_tx').where('userId', '==', snap.id).get()
  return {
    id: snap.id,
    name: [u.first_name, u.last_name].filter(Boolean).join(' ') || (u.username ? `@${u.username}` : `ID ${snap.id}`),
    username: u.username ?? null,
    balance: Number(u.walletBalance) || 0,
    expiresAt: typeof u.walletExpiresAt === 'string' ? u.walletExpiresAt : null,
    expired: !walletLive(u),
    history: txs.docs.map((d) => d.data()).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 15),
  }
}

/** Bitta mijozga qo'shish (+) yoki ayirish (−). */
export async function walletGrant(actor: Staff, body: Record<string, unknown>) {
  const amount = Math.round(Number(body.amount))
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > MAX_AMOUNT) throw new Error('Summa noto‘g‘ri')
  const note = String(body.note ?? '').trim().slice(0, 200)
  const snap = await findUser(body.user)
  const db = await adminDb()
  const settings = readWalletSettings((await db.collection('settings').doc('wallet').get()).data())
  const at = new Date().toISOString()
  let expiresAt = ''
  const balance = await db.runTransaction(async (tx) => {
    const user = (await tx.get(snap.ref)).data() ?? {}
    const current = liveBalance(user)
    const next = current + amount
    if (next < 0) throw new Error(`Balansda faqat ${som(current)} bor`)
    // Qo'shilganda muddat yangilanadi (hozirdan validDays kun), ayirilganda — o'zgarmaydi
    expiresAt = amount > 0 ? expiryFrom(settings) : String(user.walletExpiresAt ?? '')
    tx.set(snap.ref, { walletBalance: next, walletInit: true, ...(amount > 0 ? { walletExpiresAt: expiresAt } : {}) }, { merge: true })
    tx.set(db.collection('wallet_tx').doc(), { userId: snap.id, amount, type: 'grant', note, by: actor.name || actor.email, at, balanceAfter: next })
    return next
  })
  let notified = false
  if (amount > 0 && body.notify !== false) {
    const lang = await userLang(snap.id)
    const res = await sendMessage(snap.id, NOTIFY[lang](escapeHtml(som(amount)), escapeHtml(som(balance)), day(expiresAt)))
    notified = res.ok
  }
  return { ok: true, id: snap.id, balance, notified }
}
