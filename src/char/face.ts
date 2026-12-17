// 얼굴 꾸미기: 눈·코·입·턱 모양(정점 변형), 눈동자 색(눈 텍스처), 화장과 문양(피부 텍스처)
import * as THREE from 'three'

export type FaceKey =
  | 'eyeSize' | 'eyeTilt' | 'eyeGap' | 'eyeY'
  | 'browY' | 'browTilt' | 'browThick'
  | 'noseSize' | 'noseH'
  | 'mouthW' | 'smile' | 'lip'
  | 'jaw' | 'chin' | 'cheek'

export const FACE_SLIDERS: { key: FaceKey; label: string; lo: string; hi: string; group: string }[] = [
  { key: 'eyeSize', label: '눈 크기', lo: '작게', hi: '크게', group: '눈' },
  { key: 'eyeTilt', label: '눈꼬리', lo: '처진 눈', hi: '올라간 눈', group: '눈' },
  { key: 'eyeGap', label: '눈 사이', lo: '좁게', hi: '넓게', group: '눈' },
  { key: 'eyeY', label: '눈 높이', lo: '아래', hi: '위', group: '눈' },
  { key: 'browY', label: '눈썹 높이', lo: '아래', hi: '위', group: '눈썹' },
  { key: 'browTilt', label: '눈썹 각도', lo: '순한 눈썹', hi: '치켜뜬 눈썹', group: '눈썹' },
  { key: 'browThick', label: '눈썹 굵기', lo: '가늘게', hi: '굵게', group: '눈썹' },
  { key: 'noseSize', label: '코 크기', lo: '작게', hi: '크게', group: '코' },
  { key: 'noseH', label: '콧대', lo: '낮게', hi: '높게', group: '코' },
  { key: 'mouthW', label: '입 너비', lo: '작은 입', hi: '큰 입', group: '입' },
  { key: 'smile', label: '입꼬리', lo: '내려감', hi: '올라감', group: '입' },
  { key: 'lip', label: '입술 두께', lo: '얇게', hi: '도톰하게', group: '입' },
  { key: 'jaw', label: '턱 너비', lo: '갸름하게', hi: '각지게', group: '얼굴형' },
  { key: 'chin', label: '턱 길이', lo: '짧게', hi: '길게', group: '얼굴형' },
  { key: 'cheek', label: '광대', lo: '밋밋하게', hi: '도드라지게', group: '얼굴형' },
]

export interface EyeLook { color?: string; pupil?: number; slit?: boolean; glow?: boolean }
export interface Makeup { lip?: string; lipA?: number; blush?: number; shadow?: string; shadowA?: number; freckles?: number; mark?: number; markColor?: string }

export const EYE_COLORS = ['#5a3a22', '#2f1e12', '#3f6fb0', '#4f8a5a', '#8a7a3a', '#7a8796', '#b0302a', '#8a4fc0', '#d9a520', '#3fc0c8']
export const LIP_COLORS = ['#b8685e', '#c2414e', '#e07a7a', '#8a3048', '#d68a6a', '#6a3a4a', '#a0a0c0']
export const SHADOW_COLORS = ['#7a4a3a', '#8a5a9a', '#3a4a6a', '#b06a4a', '#2a2a2a', '#c09a4a']
export const MARK_COLORS = ['#b0201a', '#1a2a6a', '#2a2a2a', '#e0b040', '#ffffff', '#3a8a5a']
export const MARKS = ['없음', '흉터', '전사 문양', '이마 점', '초승달', '눈물 문양', '점', '뺨 문양']

// 얼굴 기준점 (기본 자세, 모델 공간 m)
const LM = {
  m: { ex: 0.0337, ey: 1.6985, ez: 0.066, ny: 1.655, nz: 0.115, my: 1.623, mz: 0.093, cy: 1.59, cz: 0.086 },
  f: { ex: 0.0345, ey: 1.656, ez: 0.059, ny: 1.615, nz: 0.112, my: 1.593, mz: 0.097, cy: 1.556, cz: 0.083 },
}

const fall = (d: number, r: number) => (d >= r ? 0 : (1 - (d / r) ** 2) ** 2)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

type F = Partial<Record<FaceKey, number>>

// 머리(피부) 정점 이동량
function headDelta(b: 'm' | 'f', F: F, P: THREE.Vector3, out: THREE.Vector3, eyeball = false) {
  const L = LM[b]
  let dx = 0, dy = 0, dz = 0
  const v = (k: FaceKey) => F[k] ?? 0
  for (const s of [-1, 1]) {
    // 눈
    const rx = P.x - s * L.ex, ry = P.y - L.ey, rz = P.z - L.ez
    const d = Math.hypot(rx, ry, rz)
    if (eyeball) {
      if (Math.sign(P.x) !== s) continue
      const k = v('eyeSize') * 0.12
      dx += rx * k; dy += ry * k; dz += rz * k
      dx += s * v('eyeGap') * 0.004
      dy += v('eyeY') * 0.004
      continue
    }
    const w = P.z > L.ez - 0.03 ? fall(d, 0.03) : 0
    if (w > 0) {
      const k = v('eyeSize') * 0.16 * w
      dx += rx * k; dy += ry * k * 1.15; dz += rz * k * 0.3
      const outer = clamp((P.x * s - L.ex) / 0.016, -1.5, 1.5)
      dy += v('eyeTilt') * 0.0045 * outer * w
      dx += s * v('eyeGap') * 0.004 * w
      dy += v('eyeY') * 0.004 * w
    }
    // 눈썹 둘레
    const bx = P.x - s * L.ex, by = P.y - (L.ey + 0.02), bz = P.z - (L.ez + 0.014)
    const wb = P.z > L.ez - 0.02 ? fall(Math.hypot(bx, by, bz), 0.03) : 0
    if (wb > 0) {
      dy += v('browY') * 0.004 * wb
      dy += v('browTilt') * 0.004 * clamp((P.x * s - L.ex) / 0.022, -1.5, 1.5) * wb
    }
    // 광대
    const cx = P.x - s * 0.043, cy = P.y - (L.ny - 0.004), cz = P.z - (L.ez + 0.004)
    const wc = fall(Math.hypot(cx, cy, cz), 0.03)
    if (wc > 0) { dx += s * v('cheek') * 0.004 * wc; dz += v('cheek') * 0.003 * wc }
  }
  if (!eyeball) {
    // 코
    const nx = P.x, ny = P.y - L.ny, nz = P.z - (L.nz - 0.014)
    const wn = P.z > L.nz - 0.045 ? fall(Math.hypot(nx, ny, nz), 0.028) : 0
    if (wn > 0) {
      const k = v('noseSize') * 0.22 * wn
      dx += nx * k; dy += ny * k; dz += nz * k
      dz += v('noseH') * 0.006 * wn * clamp(1 - Math.abs(P.x) / 0.02, 0, 1)
    }
    // 입
    const mx = P.x, my = P.y - L.my, mz = P.z - L.mz
    const dm = Math.hypot(mx, my, mz)
    const wm = P.z > L.mz - 0.035 ? fall(dm, 0.034) : 0
    if (wm > 0) {
      dx += mx * v('mouthW') * 0.28 * wm
      const corner = clamp((Math.abs(P.x) / 0.024) ** 2, 0, 1.6)
      dy += v('smile') * 0.0042 * corner * wm
      const wl = fall(dm, 0.018)
      dy += my * v('lip') * 0.45 * wl
      dz += v('lip') * 0.0025 * wl
    }
    // 턱
    if (P.y < L.my + 0.012 && P.y > L.my - 0.09 && P.z > -0.05) {
      const t = clamp((L.my + 0.012 - P.y) / 0.045, 0, 1)
      dx += P.x * v('jaw') * 0.13 * t
    }
    const wch = fall(Math.hypot(P.x, P.y - L.cy, P.z - L.cz), 0.038)
    if (wch > 0) { dy += -v('chin') * 0.008 * wch; dz += v('chin') * 0.004 * wch }
  }
  out.set(dx, dy, dz)
}

// 뼈 가중치로 섞인 정점 행렬 (원본 정점 → 기본 자세 위치)
function vertexMatrix(m: THREE.SkinnedMesh, i: number, out: THREE.Matrix4) {
  const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight
  const e = out.elements
  e.fill(0)
  const tmp = new THREE.Matrix4()
  for (let k = 0; k < 4; k++) {
    const w = sw.getComponent(i, k)
    if (!w) continue
    const bi = si.getComponent(i, k)
    tmp.multiplyMatrices(m.skeleton.bones[bi].matrixWorld, m.skeleton.boneInverses[bi])
    for (let j = 0; j < 16; j++) e[j] += tmp.elements[j] * w
  }
  out.premultiply(m.bindMatrixInverse).multiply(m.bindMatrix)
  return out
}

// 정점 변형 (기하 복사본에 적용)
export function deformFace(m: THREE.SkinnedMesh, body: 'm' | 'f', F: F, kind: 'head' | 'eyes' | 'brows') {
  const any = Object.values(F).some((x) => x)
  if (!any) return
  const geo = m.geometry.clone()
  m.geometry = geo
  const src = geo.attributes.position
  const arr = new Float32Array(src.count * 3)
  const raw = new THREE.Vector3(), P = new THREE.Vector3(), D = new THREE.Vector3()
  const M = new THREE.Matrix4(), N = new THREE.Matrix3()
  const L = LM[body]
  for (let i = 0; i < src.count; i++) {
    raw.fromBufferAttribute(src, i)
    arr[i * 3] = raw.x; arr[i * 3 + 1] = raw.y; arr[i * 3 + 2] = raw.z
    vertexMatrix(m, i, M)
    P.copy(raw).applyMatrix4(M)
    if (kind === 'head' && (P.y < L.my - 0.12 || P.z < -0.06)) continue
    headDelta(body, F, P, D, kind === 'eyes')
    if (kind === 'brows') {
      const s = Math.sign(P.x) || 1
      const cy = L.ey + 0.022
      D.y += (P.y - cy) * (F.browThick ?? 0) * 0.5
      void s
    }
    if (D.lengthSq() < 1e-12) continue
    N.setFromMatrix4(M).invert()
    D.applyMatrix3(N)
    arr[i * 3] += D.x; arr[i * 3 + 1] += D.y; arr[i * 3 + 2] += D.z
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
  geo.computeBoundingSphere()
}

// ───── 눈동자 ─────
const eyeCache = new Map<string, THREE.Texture>()
export function eyeTexture(base: THREE.Texture, e: EyeLook): THREE.Texture {
  const key = `${e.color}|${e.pupil ?? 1}|${e.slit ? 1 : 0}`
  const hit = eyeCache.get(key)
  if (hit) return hit
  const img = base.image as CanvasImageSource & { width: number; height: number }
  const W = 512
  const c = document.createElement('canvas'); c.width = c.height = W
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(img, 0, 0, W, W)
  const d = x.getImageData(0, 0, W, W)
  const col = new THREE.Color(e.color ?? EYE_COLORS[0])
  const cx = W * 0.498, cy = W * 0.498
  const R = W * 0.104
  const pr = W * 0.036 * (e.pupil ?? 1)
  for (let yy = Math.floor(cy - R - 2); yy < cy + R + 2; yy++) for (let xx = Math.floor(cx - R - 2); xx < cx + R + 2; xx++) {
    const dx = xx - cx, dy = yy - cy
    const r = Math.hypot(dx, dy)
    if (r > R + 1.5) continue
    const o = (yy * W + xx) * 4
    const p = d.data
    const lum = (p[o] * 0.3 + p[o + 1] * 0.59 + p[o + 2] * 0.11) / 255
    if (lum > 0.78) continue // 반짝이는 점은 그대로
    const edge = clamp(R + 1.5 - r, 0, 1)
    // 홍채: 가운데 밝고 바깥 어둡게, 결 무늬 살리기
    const ring = 0.55 + 0.75 * lum + 0.25 * (1 - r / R)
    let nr = col.r * 255 * ring, ng = col.g * 255 * ring, nb = col.b * 255 * ring
    const inPupil = e.slit ? Math.abs(dx) < pr * 0.35 && Math.abs(dy) < R * 0.9 : r < pr
    if (inPupil) { nr = ng = nb = 12 }
    else if (r > R - 3) { nr *= 0.55; ng *= 0.55; nb *= 0.55 }
    p[o] = p[o] * (1 - edge) + clamp(nr, 0, 255) * edge
    p[o + 1] = p[o + 1] * (1 - edge) + clamp(ng, 0, 255) * edge
    p[o + 2] = p[o + 2] * (1 - edge) + clamp(nb, 0, 255) * edge
  }
  x.putImageData(d, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.flipY = base.flipY
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = base.wrapS; t.wrapT = base.wrapT
  eyeCache.set(key, t)
  return t
}

// ───── 피부: 화장과 문양 ─────
// 기준점 근처 정점의 UV를 찾아 그 자리에 그린다
function uvAt(m: THREE.SkinnedMesh, target: THREE.Vector3) {
  const pos = m.geometry.attributes.position, uv = m.geometry.attributes.uv
  if (!uv) return null
  const raw = new THREE.Vector3(), M = new THREE.Matrix4()
  let best = -1, bd = 1e9
  for (let i = 0; i < pos.count; i++) {
    raw.fromBufferAttribute(pos, i)
    vertexMatrix(m, i, M)
    raw.applyMatrix4(M)
    const d = raw.distanceToSquared(target)
    if (d < bd) { bd = d; best = i }
  }
  return best < 0 ? null : new THREE.Vector2(uv.getX(best), uv.getY(best))
}

const skinCache = new Map<string, THREE.Texture>()
const uvCache = new Map<string, Record<string, THREE.Vector2 | null>>()
export function hasMakeup(mk?: Makeup) {
  return !!mk && !!((mk.lipA ?? 0) > 0 || (mk.blush ?? 0) > 0 || (mk.shadowA ?? 0) > 0 || (mk.freckles ?? 0) > 0 || (mk.mark ?? 0) > 0)
}
export function skinTexture(m: THREE.SkinnedMesh, base: THREE.Texture, body: 'm' | 'f', mk: Makeup): THREE.Texture {
  const key = body + JSON.stringify(mk)
  const hit = skinCache.get(key)
  if (hit) return hit
  const L = LM[body]
  let U = uvCache.get(body)
  if (!U) {
    const V = (x: number, y: number, z: number) => uvAt(m, new THREE.Vector3(x, y, z))
    U = {
      mouth: V(0, L.my, L.mz), mouthR: V(0.022, L.my, L.mz - 0.012),
      eyeL: V(L.ex, L.ey + 0.012, L.ez + 0.008), eyeR: V(-L.ex, L.ey + 0.012, L.ez + 0.008),
      underL: V(L.ex, L.ey - 0.016, L.ez + 0.01), underR: V(-L.ex, L.ey - 0.016, L.ez + 0.01),
      cheekL: V(0.045, L.ny - 0.01, L.ez + 0.006), cheekR: V(-0.045, L.ny - 0.01, L.ez + 0.006),
      nose: V(0, L.ny + 0.01, L.nz - 0.004),
      brow: V(0, L.ey + 0.04, L.nz - 0.03), forehead: V(0, L.ey + 0.06, L.nz - 0.04),
    }
    uvCache.set(body, U)
  }
  const img = base.image as CanvasImageSource & { width: number; height: number }
  const W = Math.min(2048, img.width || 1024), H = Math.min(2048, img.height || 1024)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')!
  x.drawImage(img, 0, 0, W, H)
  const px = (v: THREE.Vector2 | null) => (v ? { x: v.x * W, y: v.y * H } : null)
  const eL = px(U.eyeL), eR = px(U.eyeR)
  const unit = eL && eR ? Math.hypot(eL.x - eR.x, eL.y - eR.y) : W * 0.1 // 두 눈 사이 거리
  const blob = (p: { x: number; y: number } | null, rx: number, ry: number, color: string, a: number, mode: GlobalCompositeOperation = 'source-over') => {
    if (!p || a <= 0) return
    x.save()
    x.globalCompositeOperation = mode
    x.translate(p.x, p.y); x.scale(1, ry / rx)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx)
    const col = new THREE.Color(color)
    const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.6, `rgba(${rgb},${a * 0.6})`); g.addColorStop(1, `rgba(${rgb},0)`)
    x.fillStyle = g
    x.beginPath(); x.arc(0, 0, rx, 0, Math.PI * 2); x.fill()
    x.restore()
  }
  // 눈 화장
  if ((mk.shadowA ?? 0) > 0) for (const e of [U.eyeL, U.eyeR]) blob(px(e), unit * 0.32, unit * 0.2, mk.shadow ?? SHADOW_COLORS[0], (mk.shadowA ?? 0) * 0.8, 'multiply')
  // 볼터치
  if ((mk.blush ?? 0) > 0) for (const e of [U.cheekL, U.cheekR]) blob(px(e), unit * 0.42, unit * 0.3, '#e87a7a', (mk.blush ?? 0) * 0.55)
  // 입술
  if ((mk.lipA ?? 0) > 0) {
    const mo = px(U.mouth), mr = px(U.mouthR)
    const wv = mo && mr ? Math.max(unit * 0.25, Math.abs(mr.x - mo.x) * 1.15) : unit * 0.35
    blob(mo, wv, unit * 0.14, mk.lip ?? LIP_COLORS[0], (mk.lipA ?? 0) * 0.85, 'multiply')
    blob(mo, wv * 0.8, unit * 0.1, mk.lip ?? LIP_COLORS[0], (mk.lipA ?? 0) * 0.35)
  }
  // 주근깨
  if ((mk.freckles ?? 0) > 0) {
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const n = Math.round(40 * (mk.freckles ?? 0))
    for (const e of [U.cheekL, U.cheekR, U.nose]) {
      const p = px(e); if (!p) continue
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * unit * 0.35
        x.fillStyle = `rgba(110,60,35,${0.25 + rnd() * 0.3})`
        x.beginPath(); x.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7, unit * (0.012 + rnd() * 0.012), 0, Math.PI * 2); x.fill()
      }
    }
  }
  // 문양
  const mark = mk.mark ?? 0
  if (mark > 0) {
    const col = mk.markColor ?? MARK_COLORS[0]
    x.save()
    x.strokeStyle = col; x.fillStyle = col; x.lineCap = 'round'
    const line = (a: { x: number; y: number } | null, dx1: number, dy1: number, dx2: number, dy2: number, w: number, alpha = 0.85) => {
      if (!a) return
      x.globalAlpha = alpha; x.lineWidth = w
      x.beginPath(); x.moveTo(a.x + dx1, a.y + dy1); x.lineTo(a.x + dx2, a.y + dy2); x.stroke()
    }
    if (mark === 1) { // 흉터: 왼눈 위아래로
      x.strokeStyle = '#8a4a3a'
      line(px(U.eyeL), -unit * 0.08, -unit * 0.35, unit * 0.06, unit * 0.45, unit * 0.045, 0.7)
      x.strokeStyle = '#d8a090'
      line(px(U.eyeL), -unit * 0.07, -unit * 0.34, unit * 0.05, unit * 0.44, unit * 0.015, 0.6)
    } else if (mark === 2) { // 전사 문양: 양 볼 두 줄
      for (const e of [U.cheekL, U.cheekR]) for (const k of [-1, 1]) line(px(e), -unit * 0.25, k * unit * 0.07, unit * 0.22, k * unit * 0.07 + unit * 0.02, unit * 0.05)
    } else if (mark === 3) { // 이마 점
      const p = px(U.brow); if (p) { x.globalAlpha = 0.9; x.beginPath(); x.arc(p.x, p.y, unit * 0.06, 0, Math.PI * 2); x.fill() }
    } else if (mark === 4) { // 초승달
      const p = px(U.forehead)
      if (p) {
        const R = unit * 0.16
        x.globalAlpha = 0.85
        x.save()
        x.beginPath(); x.arc(p.x, p.y, R, 0, Math.PI * 2); x.clip()
        x.beginPath(); x.arc(p.x, p.y, R, 0, Math.PI * 2); x.moveTo(p.x + unit * 0.07 + R * 0.9, p.y - unit * 0.05); x.arc(p.x + unit * 0.07, p.y - unit * 0.05, R * 0.9, 0, Math.PI * 2)
        x.fill('evenodd')
        x.restore()
      }
    } else if (mark === 5) { // 눈물 문양
      for (const e of [U.underL, U.underR]) {
        const p = px(e); if (!p) continue
        x.globalAlpha = 0.85
        x.beginPath(); x.moveTo(p.x, p.y + unit * 0.02)
        x.quadraticCurveTo(p.x + unit * 0.06, p.y + unit * 0.14, p.x, p.y + unit * 0.18)
        x.quadraticCurveTo(p.x - unit * 0.06, p.y + unit * 0.14, p.x, p.y + unit * 0.02)
        x.fill()
      }
    } else if (mark === 6) { // 점
      const p = px(U.mouthR); if (p) { x.globalAlpha = 0.9; x.fillStyle = '#3a2418'; x.beginPath(); x.arc(p.x + unit * 0.05, p.y - unit * 0.08, unit * 0.025, 0, Math.PI * 2); x.fill() }
    } else if (mark === 7) { // 뺨 문양: 소용돌이
      for (const e of [U.cheekL, U.cheekR]) {
        const p = px(e); if (!p) continue
        x.globalAlpha = 0.8; x.lineWidth = unit * 0.035
        x.beginPath()
        for (let t = 0; t < 12; t++) { const a = t * 0.55, r = unit * (0.03 + t * 0.018); const X = p.x + Math.cos(a) * r, Y = p.y + Math.sin(a) * r * 0.8; t ? x.lineTo(X, Y) : x.moveTo(X, Y) }
        x.stroke()
      }
    }
    x.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.flipY = base.flipY
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = base.wrapS; t.wrapT = base.wrapT
  t.anisotropy = 4
  if (skinCache.size > 12) skinCache.clear()
  skinCache.set(key, t)
  return t
}
