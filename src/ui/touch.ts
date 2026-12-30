import type { Action, Input } from '../engine/input'
import type { JobDef } from '../data'

// 폰·태블릿용 가상 조이스틱과 버튼
export class TouchControls {
  root: HTMLDivElement
  private btns: Record<string, HTMLDivElement> = {}

  constructor(private input: Input, job: JobDef, onMenu: () => void, onChat: () => void) {
    this.root = document.createElement('div')
    this.root.className = 'touch'
    document.body.appendChild(this.root)
    this.stick()
    const vmin = Math.min(innerWidth, innerHeight) / 100
    const big = Math.max(78, vmin * 15), mid = Math.max(54, vmin * 10.5), sm = Math.max(44, vmin * 8)
    // 공격 버튼을 중심으로 두 겹의 부채꼴로 배치해요 (θ: 0 = 위, 90 = 왼쪽)
    const cx = 16 + big / 2, cy = 20 + big / 2
    const R1 = big / 2 + mid / 2 + 12, R2 = R1 + mid + 8
    const add = (label: string, size: number, r: number, deg: number, action: Action, hold = false) => {
      const b = document.createElement('div')
      b.className = 'tb'
      b.innerHTML = label
      // 긴 스킬 이름은 원 안에 들어가게 글씨를 줄여요
      if (label.length >= 5) { b.style.fontSize = '9.5px'; b.style.lineHeight = '1.15'; b.style.padding = '0 4px'; b.style.wordBreak = 'keep-all' }
      const a = (deg * Math.PI) / 180
      const x = cx + Math.sin(a) * r, y = cy + Math.cos(a) * r
      b.style.width = b.style.height = size + 'px'
      b.style.right = x - size / 2 + 'px'
      b.style.bottom = Math.max(6, y - size / 2) + 'px'
      this.root.appendChild(b)
      this.btns[action] = b
      b.addEventListener('touchstart', (e) => {
        e.preventDefault()
        b.classList.add('down')
        input.press(action)
        if (hold) input.hold(action, true)
      }, { passive: false })
      const up = () => { b.classList.remove('down'); if (hold) input.hold(action, false) }
      b.addEventListener('touchend', up)
      b.addEventListener('touchcancel', up)
    }
    add('공격', big, 0, 0, 'attack')
    add(job.skills[0].name, mid, R1, 90, 'skill1')
    add(job.skills[1].name, mid, R1, 45, 'skill2')
    add(job.skills[2].name, mid, R1, 0, 'skill3')
    add('약', sm, R2, 0, 'potion')
    add('궁극기', mid, R2, 25, 'ult')
    add('무기', sm, R2, 50, 'swap')
    add('회피', mid, R2, 75, 'dodge')
    add('점프', mid, R2, 100, 'jump', true)
    void onMenu; void onChat
  }

  private talkBtn: HTMLDivElement | null = null
  /** 음성 채팅 '말하기' 버튼 (누르고 있는 동안 말해요) */
  setTalk(cb: ((on: boolean) => void) | null) {
    this.talkBtn?.remove()
    this.talkBtn = null
    if (!cb) return
    const b = document.createElement('div')
    b.className = 'tb talk-btn'
    b.textContent = '말하기'
    b.style.width = b.style.height = '58px'
    b.style.right = '16px'
    b.style.top = '42vh'
    b.addEventListener('touchstart', (e) => { e.preventDefault(); b.classList.add('down'); cb(true) }, { passive: false })
    const up = () => { b.classList.remove('down'); cb(false) }
    b.addEventListener('touchend', up)
    b.addEventListener('touchcancel', up)
    this.root.appendChild(b)
    this.talkBtn = b
  }

  setUltReady(on: boolean) { this.btns.ult?.classList.toggle('down', on) }

  private stick() {
    const base = document.createElement('div')
    base.className = 'stick'
    const knob = document.createElement('div')
    knob.className = 'knob'
    base.appendChild(knob)
    this.root.appendChild(base)
    let id: number | null = null
    let cx = 0, cy = 0
    const R = 60
    const move = (x: number, y: number) => {
      let dx = x - cx, dy = y - cy
      const len = Math.hypot(dx, dy)
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R }
      knob.style.transform = `translate(${dx}px, ${dy}px)`
      this.input.touchMove.x = dx / R
      this.input.touchMove.y = -dy / R
    }
    base.addEventListener('touchstart', (e) => {
      e.preventDefault()
      const t = e.changedTouches[0]
      id = t.identifier
      const r = base.getBoundingClientRect()
      cx = r.left + r.width / 2
      cy = r.top + r.height / 2
      move(t.clientX, t.clientY)
    }, { passive: false })
    base.addEventListener('touchmove', (e) => {
      e.preventDefault()
      for (const t of Array.from(e.changedTouches)) if (t.identifier === id) move(t.clientX, t.clientY)
    }, { passive: false })
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) if (t.identifier === id) {
        id = null
        knob.style.transform = ''
        this.input.touchMove.x = this.input.touchMove.y = 0
      }
    }
    base.addEventListener('touchend', end)
    base.addEventListener('touchcancel', end)
  }

  destroy() { this.root.remove() }
}
