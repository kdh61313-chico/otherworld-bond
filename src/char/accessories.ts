// 직접 만든 장신구: 모자, 귀걸이, 목 장식, 묶은 머리
// 모두 머리뼈(또는 가슴뼈) 받침 기준 위치. 받침은 T자 자세의 모델 공간 방향을 쓴다.
import * as THREE from 'three'

export const HATS = ['없음', '여행자 두건', '삿갓', '마법사 모자', '머리띠', '금관', '꽃 장식', '깃털 모자', '비녀']
export const EARRINGS = ['없음', '금 고리', '옥 구슬', '깃털', '은 귀걸이']
export const DECOS = ['없음', '목도리', '짧은 망토', '목걸이', '어깨 두름']
export const TIES = ['없음', '뒤로 묶음', '상투', '양갈래', '땋은 머리']

const mat = (color: number | string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o })

function shade(g: THREE.Object3D) {
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; (o as THREE.Mesh).frustumCulled = false } })
  return g
}

// 머리 받침 기준: 정수리 ≈ y 0.2, 이마 앞 ≈ z 0.09, 귀 ≈ x ±0.075, y 0.08
export function buildHat(i: number, accent: THREE.Color, hairTop: number) {
  const g = new THREE.Group()
  const top = hairTop
  const ac = accent.getHex()
  if (i === 2) { // 삿갓
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.16, 28, 1, true), mat(0xc8a868, { side: THREE.DoubleSide, roughness: 0.95 }))
    cone.position.y = top + 0.04
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.008, 6, 40), mat(0x8a6a38))
    rim.rotation.x = Math.PI / 2; rim.position.y = top - 0.035
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.05, 20, 1, true), mat(ac, { side: THREE.DoubleSide }))
    band.position.y = top - 0.03
    g.add(cone, rim, band)
  } else if (i === 3) { // 마법사 모자
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.012, 32), mat(ac))
    brim.position.y = top - 0.02
    const pts: THREE.Vector2[] = []
    for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector2(0.12 * (1 - t) ** 1.2 + 0.004, t * 0.36)) }
    const cone = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat(ac))
    cone.position.y = top - 0.02
    cone.rotation.z = -0.12
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.012, 6, 30), mat(0xe8c45a, { metalness: 0.6, roughness: 0.35 }))
    band.rotation.x = Math.PI / 2; band.position.y = top + 0.005
    g.add(brim, cone, band)
  } else if (i === 4) { // 머리띠
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.012, 8, 40), mat(ac))
    band.rotation.x = Math.PI / 2 - 0.25; band.position.set(0, top - 0.075, 0.005)
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.006), mat(ac))
    tail.position.set(0.03, top - 0.16, -0.11); tail.rotation.set(0.3, 0, 0.25)
    g.add(band, tail)
  } else if (i === 5) { // 금관
    const gold = mat(0xe8c45a, { metalness: 0.85, roughness: 0.3 })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.008, 6, 40), gold)
    ring.rotation.x = Math.PI / 2 - 0.2; ring.position.set(0, top - 0.06, 0.008)
    g.add(ring)
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.016), mat(ac, { metalness: 0.3, roughness: 0.15, emissive: ac, emissiveIntensity: 0.35 }))
    gem.position.set(0, top - 0.04, 0.105)
    g.add(gem)
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.32
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.04, 6), gold)
      sp.position.set(Math.sin(a) * 0.104, top - 0.035 + Math.cos(a) * 0.02, Math.cos(a) * 0.1)
      g.add(sp)
    }
  } else if (i === 6) { // 꽃 장식
    const flower = new THREE.Group()
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mat(ac, { roughness: 0.6 }))
      p.scale.set(1, 0.45, 1.5)
      const a = (k / 6) * Math.PI * 2
      p.position.set(Math.cos(a) * 0.024, 0, Math.sin(a) * 0.024); p.rotation.y = -a
      flower.add(p)
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat(0xf2d050))
    c.position.y = 0.008
    flower.add(c)
    flower.position.set(0.085, top - 0.05, 0.03); flower.rotation.set(0.2, 0, -1.1)
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), mat(0x4a8a4a))
    leaf.scale.set(0.4, 0.15, 1.4); leaf.position.set(0.09, top - 0.07, 0.0); leaf.rotation.z = -1
    g.add(flower, leaf)
  } else if (i === 7) { // 깃털 모자
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(ac))
    crown.scale.set(1.02, 0.7, 1.08); crown.position.y = top - 0.06
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.01, 28), mat(ac))
    brim.position.y = top - 0.06; brim.rotation.x = -0.12
    const feather = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(0xf2ece0))
    feather.scale.set(0.35, 0.25, 3.5); feather.position.set(0.09, top + 0.0, -0.06); feather.rotation.set(0.6, 0.3, 0.2)
    g.add(crown, brim, feather)
  } else if (i === 8) { // 비녀
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.24, 6), mat(0xe8c45a, { metalness: 0.8, roughness: 0.3 }))
    pin.rotation.z = Math.PI / 2 - 0.2; pin.position.set(0, top - 0.04, -0.1)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), mat(ac, { roughness: 0.2, emissive: ac, emissiveIntensity: 0.2 }))
    head.position.set(0.12, top - 0.016, -0.1)
    g.add(pin, head)
  }
  return shade(g)
}

export function buildEarrings(i: number, accent: THREE.Color) {
  const g = new THREE.Group()
  if (!i) return g
  for (const s of [-1, 1]) {
    let o: THREE.Object3D
    if (i === 1) { o = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 20), mat(0xe8c45a, { metalness: 0.9, roughness: 0.25 })) }
    else if (i === 2) { o = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), mat(0x4fb08a, { roughness: 0.15 })) ; o.position.y = -0.006 }
    else if (i === 3) { o = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), mat(accent.getHex())); o.scale.set(0.3, 2.4, 0.15); o.position.y = -0.025 }
    else { o = new THREE.Mesh(new THREE.OctahedronGeometry(0.008), mat(0xdfe6ee, { metalness: 0.9, roughness: 0.2 })); o.position.y = -0.008 }
    const w = new THREE.Group(); w.add(o)
    w.position.set(s * 0.078, 0.045, -0.004)
    g.add(w)
  }
  return shade(g)
}

// 목·어깨 장식 (가슴뼈 받침 기준: 목 아래 ≈ y 0.17, 앞 z 0.1)
export function buildDeco(i: number, accent: THREE.Color, f: boolean) {
  const g = new THREE.Group()
  const ac = accent.getHex()
  if (i === 1) { // 목도리
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.035, 10, 24), mat(ac, { roughness: 0.95 }))
    t.rotation.x = Math.PI / 2 - 0.15; t.scale.set(1, 1.1, 1); t.position.set(0, 0.2, 0.0)
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.025), mat(ac, { roughness: 0.95 }))
    end.position.set(0.05, 0.08, 0.1); end.rotation.set(0.15, 0, 0.12)
    g.add(t, end)
  } else if (i === 2) { // 짧은 망토 (등 뒤, 허리까지)
    const shape = new THREE.Shape()
    shape.moveTo(-0.16, 0); shape.quadraticCurveTo(0, 0.03, 0.16, 0)
    shape.lineTo(0.24, -0.42); shape.quadraticCurveTo(0, -0.46, -0.24, -0.42); shape.closePath()
    const cape = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }), mat(ac, { roughness: 0.9, side: THREE.DoubleSide }))
    cape.position.set(0, 0.2, -0.115); cape.rotation.x = -0.12
    const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 6, 24, Math.PI), mat(ac, { roughness: 0.9 }))
    clasp.position.set(0, 0.2, -0.02); clasp.rotation.set(-Math.PI / 2 + 0.2, 0, Math.PI)
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 14), mat(0xe8c45a, { metalness: 0.8, roughness: 0.3 }))
    pin.rotation.x = Math.PI / 2; pin.position.set(0.09, 0.19, 0.06)
    g.add(cape, clasp, pin)
  } else if (i === 3) { // 목걸이
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.003, 6, 30, Math.PI * 1.2), mat(0xe8c45a, { metalness: 0.9, roughness: 0.25 }))
    chain.rotation.set(Math.PI / 2 + 0.5, 0, Math.PI * 1.4); chain.position.set(0, 0.17, 0.05)
    const pend = new THREE.Mesh(new THREE.OctahedronGeometry(0.016), mat(ac, { roughness: 0.15, emissive: ac, emissiveIntensity: 0.3 }))
    pend.position.set(0, 0.105, f ? 0.12 : 0.115)
    g.add(chain, pend)
  } else if (i === 4) { // 어깨 두름 (한쪽 어깨 천)
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 6, 36), mat(ac, { roughness: 0.9 }))
    sash.rotation.x = Math.PI / 2
    sash.scale.set(0.98, 0.72, 1)
    const tilt = new THREE.Group(); tilt.add(sash)
    tilt.rotation.z = 0.75; tilt.position.set(0, 0.0, 0.0)
    g.add(tilt)
  }
  return shade(g)
}

// 묶은 머리 (머리 받침 기준)
export function buildTie(i: number, hair: THREE.Color, top: number) {
  const g = new THREE.Group()
  const hm = mat(hair.getHex(), { roughness: 0.75 })
  const tieM = mat(0x8a2a2a)
  const lock = (len: number, r: number) => {
    const pts: THREE.Vector3[] = []
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(new THREE.Vector3(Math.sin(t * 2) * 0.01, -t * len, -t * t * 0.05)) }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, r, 8)
    // 끝으로 갈수록 가늘게
    const p = tube.attributes.position
    const v = new THREE.Vector3()
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k)
      const t = Math.min(1, -v.y / len)
      const c = new THREE.Vector3(Math.sin(t * 2) * 0.01, v.y, -t * t * 0.05)
      v.sub(c).multiplyScalar(1 - t * 0.6).add(c)
      p.setXYZ(k, v.x, v.y, v.z)
    }
    tube.computeVertexNormals()
    return new THREE.Mesh(tube, hm)
  }
  if (i === 1) { // 뒤로 묶음
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), hm)
    knot.position.set(0, top - 0.07, -0.1)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 14), tieM)
    band.position.set(0, top - 0.09, -0.12); band.rotation.x = 1.2
    const tail = lock(0.26, 0.026); tail.position.set(0, top - 0.09, -0.125)
    g.add(knot, band, tail)
  } else if (i === 2) { // 상투
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), hm)
    bun.scale.set(1, 1.25, 1); bun.position.set(0, top + 0.03, -0.02)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 16), tieM)
    band.rotation.x = Math.PI / 2; band.position.set(0, top + 0.0, -0.02)
    g.add(bun, band)
  } else if (i === 3) { // 양갈래
    for (const s of [-1, 1]) {
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), hm)
      knot.position.set(s * 0.095, top - 0.08, -0.04)
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 14), tieM)
      band.position.set(s * 0.105, top - 0.1, -0.045); band.rotation.set(1.2, 0, s * 0.3)
      const tail = lock(0.22, 0.022); tail.position.set(s * 0.105, top - 0.1, -0.045); tail.rotation.z = s * 0.25
      g.add(knot, band, tail)
    }
  } else if (i === 4) { // 땋은 머리
    for (let k = 0; k < 7; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.026 - k * 0.0022, 8, 6), hm)
      b.scale.set(1, 1.35, 1)
      b.position.set((k % 2 ? 0.006 : -0.006), top - 0.1 - k * 0.045, -0.12 - k * 0.012)
      g.add(b)
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.005, 6, 12), tieM)
    band.position.set(0, top - 0.1 - 7 * 0.045, -0.2); band.rotation.x = 1.4
    g.add(band)
  }
  return shade(g)
}
