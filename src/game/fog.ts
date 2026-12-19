// 지도 안개: 가 본 곳만 지도에 보여요. 칸마다 1비트로 저장해요.
import { WORLD as BOUNDS, CORE } from '../world/continent'

const CELL = 32

export class Fog {
  readonly cols = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL)
  readonly rows = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL)
  private bits: Uint8Array
  private cv = document.createElement('canvas')
  private dirty = true
  private big = document.createElement('canvas')
  private lastPaint = -1e9

  constructor(saved?: string) {
    this.bits = new Uint8Array(Math.ceil((this.cols * this.rows) / 8))
    if (saved) {
      try {
        const raw = atob(saved)
        // 맵 크기가 바뀌었으면 예전 기록은 버려요
        if (raw.length === this.bits.length) for (let i = 0; i < raw.length; i++) this.bits[i] = raw.charCodeAt(i)
        else {
          // 예전 지도(교역 도시 일대, 16m 칸)의 기록을 새 대륙 지도로 옮겨요
          const oc = Math.ceil((CORE.maxX - CORE.minX) / 16), or = Math.ceil((CORE.maxZ - CORE.minZ) / 16)
          if (raw.length === Math.ceil((oc * or) / 8)) for (let r = 0; r < or; r++) for (let c = 0; c < oc; c++) {
            const i = r * oc + c
            if (!((raw.charCodeAt(i >> 3) >> (i & 7)) & 1)) continue
            const wx = CORE.minX + (c + 0.5) * 16, wz = CORE.minZ + (r + 0.5) * 16
            const k = Math.floor((wz - BOUNDS.minZ) / CELL) * this.cols + Math.floor((wx - BOUNDS.minX) / CELL)
            this.bits[k >> 3] |= 1 << (k & 7)
          }
        }
      } catch { /* 깨진 기록은 무시 */ }
    }
    this.cv.width = this.cols; this.cv.height = this.rows
    this.big.width = this.cols * 4; this.big.height = this.rows * 4
  }

  private has(c: number, r: number) { const i = r * this.cols + c; return (this.bits[i >> 3] >> (i & 7)) & 1 }

  // (x, z) 둘레 반경 r 안을 밝혀요. 새로 밝힌 칸이 있으면 true
  reveal(x: number, z: number, r = 70) {
    const c0 = Math.floor((x - r - BOUNDS.minX) / CELL), c1 = Math.floor((x + r - BOUNDS.minX) / CELL)
    const r0 = Math.floor((z - r - BOUNDS.minZ) / CELL), r1 = Math.floor((z + r - BOUNDS.minZ) / CELL)
    let changed = false
    for (let rr = Math.max(0, r0); rr <= Math.min(this.rows - 1, r1); rr++) {
      for (let cc = Math.max(0, c0); cc <= Math.min(this.cols - 1, c1); cc++) {
        const wx = BOUNDS.minX + (cc + 0.5) * CELL, wz = BOUNDS.minZ + (rr + 0.5) * CELL
        if (Math.hypot(wx - x, wz - z) > r) continue
        const i = rr * this.cols + cc
        if (!((this.bits[i >> 3] >> (i & 7)) & 1)) { this.bits[i >> 3] |= 1 << (i & 7); changed = true }
      }
    }
    if (changed) this.dirty = true
    return changed
  }

  seen(x: number, z: number) {
    const c = Math.floor((x - BOUNDS.minX) / CELL), r = Math.floor((z - BOUNDS.minZ) / CELL)
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return false
    return !!this.has(c, r)
  }

  // 안개 그림: 칸 하나를 4픽셀로 늘리고 흐리게 번지게 해서 가장자리가 구름처럼 부드러워요
  canvas() {
    if (this.dirty && performance.now() - this.lastPaint > 1500) {
      this.dirty = false
      this.lastPaint = performance.now()
      const x = this.cv.getContext('2d')!
      const img = x.createImageData(this.cols, this.rows)
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
        const o = (r * this.cols + c) * 4
        img.data[o] = 14; img.data[o + 1] = 10; img.data[o + 2] = 8
        img.data[o + 3] = this.has(c, r) ? 0 : 255
      }
      x.putImageData(img, 0, 0)
      const bx = this.big.getContext('2d')!
      bx.clearRect(0, 0, this.big.width, this.big.height)
      bx.imageSmoothingEnabled = true
      bx.filter = 'blur(5px)'
      bx.drawImage(this.cv, 0, 0, this.big.width, this.big.height)
      bx.filter = 'none'
    }
    return this.big
  }

  serialize() { let s = ''; for (let i = 0; i < this.bits.length; i++) s += String.fromCharCode(this.bits[i]); return btoa(s) }
}
