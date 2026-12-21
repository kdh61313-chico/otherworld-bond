// 종족 특징 모양: 풍성한 털 꼬리, 짐승 귀, 휘어진 뿔
// 모두 몸 크기(머리 받침, 골반 받침) 기준 미터 단위예요.
import * as THREE from 'three'

/** 털 꼬리: 마디마다 굵기가 다른 타원구를 이어 붙여요. 뿌리는 가늘고, 가운데가 통통하고, 끝은 붓처럼 모여요.
 *  아래로 내려갔다가 위로 휘어 올라가는 S자 모양이에요. joints를 흔들면 살랑거려요. */
export function furTail(o: { len: number; thick: number; fur: THREE.Material; tip?: THREE.Material; tipFrac?: number; curl?: number; segs?: number }) {
  const N = o.segs ?? 10
  const L = o.len / N
  const root = new THREE.Group()
  const joints: THREE.Group[] = []
  let parent: THREE.Object3D = root
  const curl = o.curl ?? 1
  const tipFrom = Math.floor(N * (1 - (o.tipFrac ?? 0.25)))
  // 굵기: 뿌리는 가늘고 → 가운데 통통 → 끝은 붓끝처럼 뾰족
  const prof = (t: number) => (t < 0.5 ? 0.4 + 0.6 * Math.sin((t / 0.5) * Math.PI / 2) : 1 - 0.92 * Math.pow((t - 0.5) / 0.5, 1.4))
  for (let k = 0; k < N; k++) {
    const t0 = k / N, t1 = (k + 1) / N
    const r0 = o.thick * prof(t0), r1 = Math.max(0.004, o.thick * prof(t1))
    const j = new THREE.Group()
    const mat = k >= tipFrom && o.tip ? o.tip : o.fur
    // 이어지는 원뿔대 + 마디마다 구: 끊김 없이 매끈한 꼬리
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, L, 14, 1, true), mat)
    seg.position.y = -L / 2; seg.castShadow = true
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r0, 14, 10), mat)
    j.add(seg, ball)
    // 살짝 아래로 늘어졌다가 위로 둥글게 말려 올라가요
    j.rotation.x = k === 0 ? 0 : t0 < 0.3 ? -0.06 : 0.2 * curl
    parent.add(j); joints.push(j)
    const next = new THREE.Group(); next.position.y = -L; j.add(next); parent = next
  }
  return { root, joints }
}

/** 짐승 귀: 둥근 삼각형을 얇게 뽑아낸 바깥 귀 + 분홍 속귀 + 끝의 털 */
export function animalEar(o: { w: number; h: number; fur: THREE.Material; inner: THREE.Material; pointy?: number }) {
  const g = new THREE.Group()
  const sh = (w: number, h: number) => {
    const s = new THREE.Shape()
    const p = o.pointy ?? 0.5
    s.moveTo(-w / 2, 0)
    s.quadraticCurveTo(-w * 0.55, h * 0.55, -w * 0.08 * (1 - p), h)
    s.lineTo(w * 0.08 * (1 - p), h)
    s.quadraticCurveTo(w * 0.55, h * 0.55, w / 2, 0)
    s.quadraticCurveTo(0, -h * 0.08, -w / 2, 0)
    return s
  }
  const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(sh(o.w, o.h), { depth: o.w * 0.16, bevelEnabled: true, bevelThickness: o.w * 0.06, bevelSize: o.w * 0.05, bevelSegments: 2, curveSegments: 10 }), o.fur)
  outer.position.z = -o.w * 0.08
  const inner = new THREE.Mesh(new THREE.ExtrudeGeometry(sh(o.w * 0.62, o.h * 0.78), { depth: o.w * 0.05, bevelEnabled: false, curveSegments: 10 }), o.inner)
  inner.position.set(0, o.h * 0.06, o.w * 0.1)
  // 속귀 털 몇 가닥
  for (let k = -1; k <= 1; k++) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(o.w * 0.06, o.h * 0.35, 4), o.fur)
    tuft.position.set(k * o.w * 0.12, o.h * 0.2, o.w * 0.16); tuft.rotation.z = -k * 0.35
    g.add(tuft)
  }
  outer.castShadow = true
  g.add(outer, inner)
  // 귀는 살짝 앞쪽으로 오목하게
  g.rotation.x = -0.18
  return g
}

/** 휘어진 뿔: 곡선을 따라 굵기가 줄어드는 관. curl이 클수록 뒤로 크게 말려요. 마디 고리 무늬가 있어요. */
export function curvedHorn(o: { len: number; r: number; curl: number; out: number; mat: THREE.Material; rings?: THREE.Material }) {
  const pts: THREE.Vector3[] = []
  const N = 8
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const a = t * o.curl
    // 위로 솟다가 뒤로 휘고, 바깥(x)으로 살짝 벌어져요
    pts.push(new THREE.Vector3(o.out * t * t * o.len, Math.sin(a) / Math.max(0.001, o.curl) * o.len, -(1 - Math.cos(a)) / Math.max(0.001, o.curl) * o.len))
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  const TS = 24, RS = 10
  const geo = new THREE.TubeGeometry(curve, TS, o.r, RS, false)
  // 끝으로 갈수록 가늘게
  const pos = geo.attributes.position as THREE.BufferAttribute
  const c = new THREE.Vector3(), v = new THREE.Vector3()
  for (let i = 0; i <= TS; i++) {
    const t = i / TS
    curve.getPointAt(t, c)
    const k = 1 - 0.9 * Math.pow(t, 0.9)
    for (let j = 0; j <= RS; j++) {
      const idx = i * (RS + 1) + j
      v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c)
      pos.setXYZ(idx, v.x, v.y, v.z)
    }
  }
  geo.computeVertexNormals()
  const g = new THREE.Group()
  const m = new THREE.Mesh(geo, o.mat); m.castShadow = true
  g.add(m)
  if (o.rings) for (let i = 1; i < 4; i++) {
    const t = i * 0.18
    const p = curve.getPointAt(t), tan = curve.getTangentAt(t)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r * (1 - 0.9 * t) * 1.02, o.r * 0.12, 5, 14), o.rings)
    ring.position.copy(p); ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan)
    g.add(ring)
  }
  return g
}

/** 엘프 귀: 길고 끝이 뾰족한 잎 모양. 바깥쪽으로 비스듬히 뒤로 뻗어요 */
export function elfEar(o: { len: number; skin: THREE.Material; inner: THREE.Material }) {
  const g = new THREE.Group()
  const L = o.len, W = L * 0.42
  const sh = (k: number) => {
    const s = new THREE.Shape()
    s.moveTo(0, -W * 0.5 * k)
    s.bezierCurveTo(L * 0.35 * k, -W * 0.62 * k, L * 0.75 * k, -W * 0.25 * k, L * k, W * 0.18 * k)
    s.bezierCurveTo(L * 0.62 * k, W * 0.2 * k, L * 0.3 * k, W * 0.5 * k, 0, W * 0.5 * k)
    s.quadraticCurveTo(-W * 0.12, 0, 0, -W * 0.5 * k)
    return s
  }
  const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(sh(1), { depth: W * 0.12, bevelEnabled: true, bevelThickness: W * 0.06, bevelSize: W * 0.05, bevelSegments: 2, curveSegments: 12 }), o.skin)
  const inner = new THREE.Mesh(new THREE.ExtrudeGeometry(sh(0.72), { depth: W * 0.04, bevelEnabled: false, curveSegments: 12 }), o.inner)
  inner.position.set(L * 0.06, 0, W * 0.15)
  outer.castShadow = true
  g.add(outer, inner)
  return g
}

/** 접힌 용 날개: 뼈대 세 줄 사이에 얇은 막 */
export function dragonWing(o: { span: number; bone: THREE.Material; skin: THREE.Material }) {
  const g = new THREE.Group()
  const S = o.span
  const tips: [number, number][] = [[S, S * 0.55], [S * 0.92, S * 0.1], [S * 0.66, -S * 0.3], [S * 0.32, -S * 0.42]]
  const mem = new THREE.Shape()
  mem.moveTo(0, 0)
  for (let i = 0; i < tips.length; i++) {
    const [x, y] = tips[i]
    if (i === 0) mem.lineTo(x, y)
    else { const [px, py] = tips[i - 1]; mem.quadraticCurveTo((px + x) / 2 - S * 0.12, (py + y) / 2 - S * 0.05, x, y) }
  }
  mem.quadraticCurveTo(S * 0.1, -S * 0.2, 0, 0)
  const m = new THREE.Mesh(new THREE.ShapeGeometry(mem, 14), o.skin)
  g.add(m)
  for (const [x, y] of tips) {
    const len = Math.hypot(x, y)
    const b = new THREE.Mesh(new THREE.CylinderGeometry(S * 0.012, S * 0.03, len, 6), o.bone)
    b.position.set(x / 2, y / 2, 0.003); b.rotation.z = Math.atan2(y, x) - Math.PI / 2
    const claw = new THREE.Mesh(new THREE.ConeGeometry(S * 0.025, S * 0.09, 5), o.bone)
    claw.position.set(x, y, 0.003); claw.rotation.z = Math.atan2(y, x) - Math.PI / 2
    g.add(b, claw)
  }
  return g
}
