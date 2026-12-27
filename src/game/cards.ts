// 여관 '푸른 닻'의 카드 놀이: 높다·낮다를 맞힐수록 판돈이 불어나요
import type { SaveData } from '../save'

type Row = { label: string; sub?: string; run: () => void }
export interface CardsHost {
  readonly save: SaveData
  choose(title: string, note: string, rows: Row[]): void
  talk(lines: string[], done?: () => void): void
  toast(m: string): void
  banner(t: string, sub: string): void
  persist(): void
}
export const CARD_NPC = { x: 30.5, z: 12.5 }
const FACE = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUIT = ['♠', '♥', '◆', '♣']
const BETS = [50, 100, 300, 1000]
const MAX_STREAK = 6, DAILY = 20
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const card = () => ({ v: 1 + Math.floor(Math.random() * 13), s: Math.floor(Math.random() * 4) })
const show = (c: { v: number; s: number }) => `${SUIT[c.s]}${FACE[c.v]}`

export class Cards {
  private pot = 0; private bet = 0; private streak = 0; private cur = card()
  constructor(private h: CardsHost) {}
  private rec() {
    const s = this.h.save, k = dayKey()
    if (!s.cards || s.cards.day !== k) s.cards = { day: k, plays: 0, best: s.cards?.best ?? 0, won: s.cards?.won ?? 0 }
    return s.cards
  }
  talk(name: string) {
    const r = this.rec()
    this.h.talk([`${name}: 높다, 낮다! 다음 카드가 지금 카드보다 높을지 낮을지만 맞히면 돼. 맞힐수록 판돈이 불어나지.`, `${name}: 같은 숫자가 나오면 무승부, 그대로 계속이야. 틀리면 판돈은 내 거고. 언제든 그만두고 챙겨 가도 돼.`], () => {
      if (r.plays >= DAILY) return this.h.choose('카드 놀이', `오늘은 ${DAILY}판을 다 했어요. 내일 다시 와요. 가장 긴 연속 ${r.best}번`, [])
      this.h.choose('카드 놀이 · 높다 낮다', `오늘 ${r.plays} / ${DAILY}판 · 가장 긴 연속 ${r.best}번 · 금화 ${this.h.save.gold}`, BETS.map((b) => ({
        label: `금화 ${b} 걸기`, sub: this.h.save.gold < b ? '금화가 모자라요' : `최대 ${MAX_STREAK}번까지 맞히면 자동으로 챙겨요`,
        run: () => { if (this.h.save.gold < b) return this.h.toast('금화가 모자라요'); this.start(b) },
      })))
    })
  }
  private start(b: number) {
    const r = this.rec()
    this.h.save.gold -= b; r.plays++
    this.bet = b; this.pot = b; this.streak = 0; this.cur = card()
    this.h.persist()
    setTimeout(() => this.round(), 60)
  }
  // 맞힐 확률이 낮을수록 배수가 커요 (집이 조금 남기는 정도)
  private mult(n: number) { return n <= 0 ? 0 : Math.max(1.08, Math.min(6, (0.94 * 12) / n)) }
  private round(msg = '') {
    const v = this.cur.v, hi = 13 - v, lo = v - 1
    const rows: Row[] = []
    if (hi > 0) rows.push({ label: `높다 ▲ (×${this.mult(hi).toFixed(2)})`, sub: `더 높은 카드 ${hi}종`, run: () => this.guess(true) })
    if (lo > 0) rows.push({ label: `낮다 ▼ (×${this.mult(lo).toFixed(2)})`, sub: `더 낮은 카드 ${lo}종`, run: () => this.guess(false) })
    if (this.streak > 0) rows.push({ label: `그만두고 금화 ${this.pot} 챙기기`, sub: `건 돈 ${this.bet} · 연속 ${this.streak}번`, run: () => this.cashOut() })
    this.h.choose(`지금 카드 「${show(this.cur)}」`, `${msg}판돈 금화 ${this.pot} · 연속 ${this.streak}번`, rows)
  }
  private guess(up: boolean) {
    const prev = this.cur, nx = card()
    this.cur = nx
    const n = up ? 13 - prev.v : prev.v - 1
    if (nx.v === prev.v) return setTimeout(() => this.round(`${show(prev)} → ${show(nx)} 같은 숫자! 무승부. `), 60)
    if ((nx.v > prev.v) === up) {
      this.pot = Math.round(this.pot * this.mult(n)); this.streak++
      const r = this.rec()
      if (this.streak > r.best) r.best = this.streak
      if (this.streak >= MAX_STREAK) return this.cashOut(`${show(prev)} → ${show(nx)} 맞혔어요! `)
      return setTimeout(() => this.round(`${show(prev)} → ${show(nx)} 맞혔어요! `), 60)
    }
    this.h.banner('카드 놀이', `${show(prev)} → ${show(nx)} · 틀렸어요. 금화 ${this.bet}을 잃었어요`)
    this.pot = 0; this.h.persist()
  }
  private cashOut(msg = '') {
    const r = this.rec(), won = this.pot
    this.h.save.gold += won; r.won = (r.won ?? 0) + Math.max(0, won - this.bet)
    this.h.banner('카드 놀이', `${msg}금화 ${won} 챙겼어요 (연속 ${this.streak}번)`)
    this.pot = 0; this.h.persist()
  }
}
