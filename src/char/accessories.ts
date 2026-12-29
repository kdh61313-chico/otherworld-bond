// 직접 만든 장신구: 모자, 귀걸이, 목 장식, 묶은 머리
// 모두 머리뼈(또는 가슴뼈) 받침 기준 위치. 받침은 T자 자세의 모델 공간 방향을 쓴다.
import * as THREE from 'three'

// 망토 그림은 색마다 하나만 만들어 같이 써요
const CAPES = new Map<string, THREE.CanvasTexture>()

export const HATS = ['없음', '여행자 두건', '삿갓', '마법사 모자', '머리띠', '금관', '꽃 장식', '깃털 모자', '비녀', '기사 투구', '복면 두건', '뿔 투구', '가면 두건']
export const EARRINGS = ['없음', '금 고리', '옥 구슬', '깃털', '은 귀걸이']
export const DECOS = ['없음', '목도리', '짧은 망토', '목걸이', '어깨 두름', '기사 망토']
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
  } else if (i === 9) { // 기사 투구: 얼굴을 다 덮는 통투구, 눈구멍, 숨구멍, 깃털 장식
    const steel = mat(0xb8c0c8, { metalness: 0.55, roughness: 0.32 })
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.128, 0.25, 22), steel); body.position.y = 0.075
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.132, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), steel); dome.position.y = 0.2
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.018, 0.03), mat(0x0a0a0e)); slit.position.set(0, 0.125, 0.122)
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.3, 0.03), steel); ridge.position.set(0, 0.12, 0.128)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.133, 0.008, 6, 28), mat(0xd8b048, { metalness: 0.7, roughness: 0.3 })); band.rotation.x = Math.PI / 2; band.position.y = 0.17
    g.add(body, dome, slit, ridge, band)
    for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 6), mat(0x0a0a0e)); h.rotation.x = Math.PI / 2; h.position.set(sx * (0.03 + k * 0.022), 0.05, 0.126); g.add(h) }
    const plume = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(ac, { roughness: 0.9 })); plume.scale.set(0.6, 0.8, 2.6); plume.position.set(0, 0.31, -0.06); plume.rotation.x = 0.4
    g.add(plume)
  } else if (i === 10 || i === 12) { // 복면 두건 / 가면 두건
    const cloth = mat(ac, { roughness: 0.95, side: THREE.DoubleSide })
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 14, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.78), cloth)
    hood.scale.set(1, 1.12, 1.06); hood.position.set(0, 0.11, -0.012)
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.16, 20, 1, true, Math.PI / 2 + 0.6, Math.PI * 2 - 1.2), cloth); drape.position.set(0, -0.04, -0.01)
    g.add(hood, drape)
    if (i === 10) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 8, Math.PI / 2 - 1.1, 2.2, Math.PI * 0.52, Math.PI * 0.3), mat(0x2a2420, { roughness: 1, side: THREE.DoubleSide })); m.position.set(0, 0.1, 0.006); g.add(m) }
    else {
      const mask = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.18, Math.PI * 0.6), mat(0xc8c6cc, { roughness: 0.45, side: THREE.DoubleSide })); mask.position.set(0, 0.11, 0.012)
      g.add(mask)
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), mat(0x0a0810)); e.scale.set(1.6, 0.8, 0.5); e.position.set(sx * 0.04, 0.125, 0.112); g.add(e) }
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.06, 0.01), mat(0x7a3ad0, { emissive: 0x6a2ab0, emissiveIntensity: 0.8 })); line.position.set(0, 0.19, 0.1); g.add(line)
    }
  } else if (i === 11) { // 뿔 투구: 둥근 쇠모자, 코가리개, 휘어진 두 뿔
    const iron = mat(0x6a6460, { metalness: 0.5, roughness: 0.45 })
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), iron); cap.position.y = 0.09
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.133, 0.012, 6, 28), mat(0x8a5a30, { metalness: 0.4 })); band.rotation.x = Math.PI / 2; band.position.y = 0.1
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.02), iron); nose.position.set(0, 0.06, 0.135)
    g.add(cap, band, nose)
    for (const sx of [-1, 1]) {
      const horn = new THREE.Group()
      for (let k = 0; k < 5; k++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.03 - k * 0.0055, 0.034 - k * 0.0055, 0.05, 8), mat(0xe8dcc0, { roughness: 0.6 })); const t = k / 5; seg.position.set(sx * (0.02 + t * 0.09), t * 0.13 + Math.sin(t * 2.4) * 0.02, -t * 0.02); seg.rotation.z = -sx * (0.9 - t * 0.9); horn.add(seg) }
      horn.position.set(sx * 0.12, 0.15, 0); g.add(horn)
    }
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
  if (i === 1) { // 목도리: 목을 두 번 감고, 앞쪽에서 매듭을 지어 두 끝이 늘어져요
    const c = document.createElement('canvas'); c.width = 32; c.height = 64
    const x = c.getContext('2d')!
    const base = '#' + accent.getHexString(), dark = '#' + accent.clone().multiplyScalar(0.7).getHexString()
    for (let y = 0; y < 64; y += 4) { x.fillStyle = (y / 4) % 2 ? base : dark; x.fillRect(0, y, 32, 4) } // 뜨개 줄무늬
    for (let y = 0; y < 64; y += 2) for (let k = 0; k < 32; k += 4) { x.fillStyle = 'rgba(0,0,0,0.08)'; x.fillRect(k + (y % 4 ? 2 : 0), y, 1, 2) }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    const knit = mat(0xffffff, { roughness: 1, side: THREE.DoubleSide }); (knit as THREE.MeshStandardMaterial).map = tex
    // 감긴 부분: 목둘레 타원을 따라 두 겹
    for (const [y, r, tilt] of [[0.19, 0.088, 0.12], [0.225, 0.08, -0.05]] as const) {
      const pts: THREE.Vector3[] = []
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * r * 1.08, y + Math.cos(a) * tilt * 0.12 - (Math.cos(a) > 0 ? 0.012 : 0), Math.cos(a) * r)) }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 32, 0.03, 8, true), knit)
      tube.scale.set(1, 0.85, 1); g.add(tube)
    }
    // 매듭과 늘어진 두 끝 (조금씩 휘어져요)
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), knit); knot.scale.set(1.1, 0.9, 0.8); knot.position.set(0.045, 0.18, 0.085); g.add(knot)
    for (const [dx, len, sway] of [[0.035, 0.24, 0.1], [0.07, 0.19, 0.22]] as const) {
      const pts = [0, 1, 2, 3].map((k) => new THREE.Vector3(dx + Math.sin(k * 0.6) * 0.012 * sway * 10, 0.17 - (k / 3) * len, 0.1 + Math.sin((k / 3) * 1.4) * 0.03))
      const strip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.026, 6), knit)
      strip.scale.set(1, 1, 0.45); strip.position.z = 0.055
      g.add(strip)
      // 술 장식
      for (let k = 0; k < 4; k++) { const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.04, 4), mat(accent.clone().multiplyScalar(0.8).getHex())); fr.position.set(pts[3].x - 0.018 + k * 0.012, pts[3].y - 0.03, pts[3].z * 0.45 + 0.055); g.add(fr) }
    }
    g.position.set(0, 0.045, -0.012) // 목에 바짝 감기게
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
  } else if (i === 5) { // 기사 망토: 무릎까지 늘어지는 긴 망토, 금테와 문장, 양 어깨 걸쇠
    const base = '#' + accent.getHexString()
    let tex = CAPES.get(base)
    if (!tex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256
    const x = c.getContext('2d')!
    const grd = x.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, base); grd.addColorStop(1, '#' + accent.clone().multiplyScalar(0.55).getHexString())
    x.fillStyle = grd; x.fillRect(0, 0, 128, 256)
    for (let k = 0; k < 128; k += 6) { x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(k, 0, 2, 256) } // 주름결
    x.strokeStyle = '#e8c45a'; x.lineWidth = 6; x.strokeRect(5, -10, 118, 260) // 금테
    // 문장: 방패 안 검과 별
    x.save(); x.translate(64, 96)
    x.fillStyle = '#e8c45a'
    x.beginPath(); x.moveTo(-26, -30); x.lineTo(26, -30); x.lineTo(26, 4); x.quadraticCurveTo(24, 26, 0, 38); x.quadraticCurveTo(-24, 26, -26, 4); x.closePath(); x.fill()
    x.fillStyle = '#f4f1ea'
    x.beginPath(); x.moveTo(-20, -24); x.lineTo(20, -24); x.lineTo(20, 3); x.quadraticCurveTo(18, 21, 0, 31); x.quadraticCurveTo(-18, 21, -20, 3); x.closePath(); x.fill()
    x.fillStyle = base; x.fillRect(-3, -20, 6, 40); x.fillRect(-12, -8, 24, 5) // 검
    x.fillStyle = '#e8c45a'; x.beginPath(); x.arc(0, 24, 3, 0, Math.PI * 2); x.fill()
    x.restore()
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    CAPES.set(base, tex)
    }
    // 위는 좁고 아래로 넓게 퍼지며, 몸을 감싸듯 휘어진 판
    const W = 10, H = 16
    const geo = new THREE.PlaneGeometry(1, 1, W, H)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let k = 0; k < pos.count; k++) {
      const u = pos.getX(k) + 0.5, v = 0.5 - pos.getY(k) // v: 0 위 → 1 아래
      const half = 0.15 + v * 0.13
      const xx = (u - 0.5) * 2 * half
      const wrap = -Math.cos((u - 0.5) * 2.2) * 0.05 + 0.05 // 양 끝이 앞쪽으로 감김
      const fold = Math.sin(u * Math.PI * 5) * 0.012 * v // 아래로 갈수록 주름
      const back = -v * 0.11 - v * v * 0.04 // 아래로 갈수록 뒤로 흘러내림
      pos.setXYZ(k, xx, -v * 0.98, wrap + fold + back)
    }
    geo.computeVertexNormals()
    const cm = mat(0xffffff, { roughness: 0.85, side: THREE.DoubleSide }); (cm as THREE.MeshStandardMaterial).map = tex
    const cape = new THREE.Mesh(geo, cm)
    cape.position.set(0, 0.22, -0.11)
    // 어깨를 덮는 망토 깃
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.016, 8, 26, Math.PI * 1.15), mat(ac, { roughness: 0.8 }))
    col.rotation.set(-Math.PI / 2 + 0.15, 0, Math.PI - Math.PI * 0.075); col.position.set(0, 0.215, -0.025)
    const gold = mat(0xe8c45a, { metalness: 0.85, roughness: 0.3 })
    for (const sx of [-1, 1]) {
      const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 16), gold)
      cl.rotation.x = Math.PI / 2; cl.position.set(sx * 0.1, 0.2, 0.055)
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.01), mat(0xc03040, { roughness: 0.15, emissive: 0x601018, emissiveIntensity: 0.5 }))
      gem.position.set(sx * 0.1, 0.2, 0.063)
      g.add(cl, gem)
    }
    const chainM = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.004, 6, 20, Math.PI), gold)
    chainM.position.set(0, 0.2, 0.058); chainM.rotation.z = Math.PI
    g.add(cape, col, chainM)
    g.userData.cape = cape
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
