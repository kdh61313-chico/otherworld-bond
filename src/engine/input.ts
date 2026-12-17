// 키보드·마우스, 터치, 게임패드를 하나로 묶은 입력
export type Action =
  | 'attack' | 'dodge' | 'jump' | 'skill1' | 'skill2' | 'skill3' | 'ult'
  | 'swap' | 'interact' | 'potion' | 'chat' | 'menu' | 'party' | 'bag' | 'charsheet' | 'tree' | 'map' | 'mount' | 'build'

const KEYMAP: Record<string, Action> = {
  Space: 'jump',
  ShiftLeft: 'dodge',
  ShiftRight: 'dodge',
  Digit1: 'skill1', KeyQ: 'skill1',
  Digit2: 'skill2', KeyE: 'skill2',
  Digit3: 'skill3', KeyR: 'skill3',
  Digit4: 'ult', KeyZ: 'ult',
  Tab: 'swap',
  KeyF: 'interact',
  KeyH: 'potion',
  Enter: 'chat',
  Escape: 'menu',
  KeyP: 'party',
  KeyI: 'bag',
  KeyC: 'charsheet',
  KeyK: 'tree',
  KeyM: 'map',
  KeyG: 'mount',
  KeyB: 'build'
}

export class Input {
  move = { x: 0, y: 0 } // x: 오른쪽, y: 앞
  look = { x: 0, y: 0 }
  zoom = 0
  private held = new Set<Action>()
  private pressed = new Set<Action>()
  private keys = new Set<string>()
  touchMove = { x: 0, y: 0 }
  usingGamepad = false
  enabled = true
  sensitivity = 1
  private canvas: HTMLElement

  constructor(canvas: HTMLElement) {
    this.canvas = canvas
    addEventListener('keydown', (e) => {
      if (!this.enabled || (e.target as HTMLElement)?.tagName === 'INPUT') return
      this.keys.add(e.code)
      const a = KEYMAP[e.code]
      if (a) {
        if (!e.repeat) this.press(a)
        this.held.add(a)
        e.preventDefault()
      }
    })
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code)
      const a = KEYMAP[e.code]
      if (a) this.held.delete(a)
    })
    addEventListener('blur', () => { this.keys.clear(); this.held.clear() })
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return
      if (document.pointerLockElement !== canvas) {
        if (!matchMedia('(pointer: coarse)').matches) canvas.requestPointerLock?.()
        return
      }
      if (e.button === 0) this.press('attack')
      if (e.button === 2) this.press('dodge')
    })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) {
        this.look.x += e.movementX * 0.0025 * this.sensitivity
        this.look.y += e.movementY * 0.0025 * this.sensitivity
      }
    })
    canvas.addEventListener('wheel', (e) => { this.zoom += Math.sign(e.deltaY) }, { passive: true })
    this.setupTouchLook()
  }

  // 화면 오른쪽 절반을 드래그하면 카메라가 돌아가요.
  private setupTouchLook() {
    let id: number | null = null
    let lx = 0, ly = 0
    this.canvas.addEventListener('touchstart', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (id === null && t.clientX > innerWidth * 0.35) { id = t.identifier; lx = t.clientX; ly = t.clientY }
      }
    }, { passive: true })
    this.canvas.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === id) {
          this.look.x += (t.clientX - lx) * 0.006 * this.sensitivity
          this.look.y += (t.clientY - ly) * 0.006 * this.sensitivity
          lx = t.clientX; ly = t.clientY
        }
      }
    }, { passive: true })
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) if (t.identifier === id) id = null
    }
    this.canvas.addEventListener('touchend', end)
    this.canvas.addEventListener('touchcancel', end)
  }

  press(a: Action) { if (this.enabled) this.pressed.add(a) }
  hold(a: Action, on: boolean) { if (on) this.held.add(a); else this.held.delete(a) }
  isHeld(a: Action) { return this.held.has(a) }

  consume(a: Action) {
    if (this.pressed.has(a)) { this.pressed.delete(a); return true }
    return false
  }

  private padPrev: boolean[] = []
  update() {
    let x = 0, y = 0
    if (this.enabled) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1
      x += this.touchMove.x
      y += this.touchMove.y
    }
    // 게임패드
    const pad = navigator.getGamepads?.().find((p) => p && p.connected)
    if (pad && this.enabled) {
      const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v)
      const lx = dz(pad.axes[0] ?? 0), ly = dz(pad.axes[1] ?? 0)
      const rx = dz(pad.axes[2] ?? 0), ry = dz(pad.axes[3] ?? 0)
      if (lx || ly || rx || ry) this.usingGamepad = true
      x += lx; y -= ly
      this.look.x += rx * 0.05 * this.sensitivity
      this.look.y += ry * 0.04 * this.sensitivity
      const map: [number, Action][] = [
        [0, 'jump'], [1, 'dodge'], [2, 'attack'], [3, 'swap'],
        [4, 'skill1'], [5, 'skill2'], [7, 'skill3'], [6, 'ult'],
        [9, 'menu'], [12, 'interact'], [13, 'potion'], [14, 'mount']
      ]
      for (const [i, a] of map) {
        const down = !!pad.buttons[i]?.pressed
        if (down && !this.padPrev[i]) { this.press(a); this.usingGamepad = true }
        this.padPrev[i] = down
      }
    }
    const len = Math.hypot(x, y)
    if (len > 1) { x /= len; y /= len }
    this.move.x = x
    this.move.y = y
  }

  endFrame() {
    this.pressed.clear()
    this.look.x = 0
    this.look.y = 0
    this.zoom = 0
  }
}
