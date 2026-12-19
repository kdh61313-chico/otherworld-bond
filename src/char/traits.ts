// 종족 특징 모양: 풍성한 털 꼬리, 짐승 귀, 휘어진 뿔
// 모두 몸 크기(머리 받침, 골반 받침) 기준 미터 단위예요.
import * as THREE from 'three'

/** 털 꼬리: 마디마다 굵기가 다른 타원구를 이어 붙여요. 뿌리는 가늘고, 가운데가 통통하고, 끝은 붓처럼 모여요.
 *  아래로 내려갔다가 위로 휘어 올라가는 S자 모양이에요. joints를 흔들면 살랑거려요. */
export function furTail(o: { len: number; thick: number; fur: THREE.Material; tip?: THREE.Material; tipFrac?: number; curl?: number; segs?: number }) {
  const N = o.segs ?? 9
  const L = o.len / N
  const root = new THREE.Group()
  const joints: THREE.Group[] = []
  let parent: THREE.Object3D = root
  const curl = o.curl ?? 1
  const tipFrom = Math.floor(N * (1 - (o.tipFrac ?? 0.25)))
  for (let k = 0; k < N; k++) {
    const t = k / (N - 1)
    // 굵기: 뿌리 0.45 → 가운데 1 → 끝 0.25
    const prof = t < 0.55 ? 0.45 + 0.55 * Math.sin((t / 0.55) * Math.PI / 2) : 1 - 0.75 * Math.pow((t - 0.55) / 0.45, 1.6)
    const r = o.thick * prof
    const j = new THREE.Group()
    const mat = k >= tipFrom && o.tip ? o.tip : o.fur
    const seg = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), mat)
    seg.scale.set(r, L * 0.78, r * 0.92)
    seg.position.y = -L / 2
    seg.castShadow = true
    j.add(seg)
    // 털 뭉치: 옆으로 삐져나온 작은 털 덩어리로 보송한 느낌
    if (k > 0 && k < tipFrom) for (let q = 0; q < 3; q++) {
      const a = q * 2.1 + k
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 5), mat)
      tuft.scale.set(r * 0.55, L * 0.5, r * 0.45)
      tuft.position.set(Math.cos(a) * r * 0.62, -L * 0.45, Math.sin(a) * r * 0.62)
      tuft.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5)
      j.add(tuft)
    }
    // 아래로 늘어졌다가(처음 마디들) 위로 둥글게 말려 올라가요
    j.rotation.x = k === 0 ? -0.2 : (t < 0.3 ? 0.04 : 0.17 * curl)
    parent.add(j); joints.push(j)
    const next = new THREE.Group(); next.position.y = -L * 0.92; j.add(next); parent = next
  }
  // 끝은 둥글게 모인 털
  const cap = new THREE.Mesh(new THREE.SphereGeometry(o.thick * 0.3, 10, 8), o.tip ?? o.fur)
  cap.scale.y = 1.6; cap.position.y = -L * 0.1
  parent.add(cap)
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
