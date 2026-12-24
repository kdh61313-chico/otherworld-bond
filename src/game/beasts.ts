import * as THREE from 'three'
import type { EnemyKind } from '../data'

// 날짐승·덩어리 괴물 다듬기: 만화 같은 큰 눈을 숨기고 작게 빛나는 눈, 뿔, 가시, 송곳니를 붙여요
const BEASTS: Partial<Record<EnemyKind, { eye: number; skin?: number; spine?: number; horn?: number }>> = {
  drake: { eye: 0xffa020, skin: 0x5a3a34, spine: 0x2a1a18, horn: 0xd8c8a8 },
  sandwyrm: { eye: 0xff5020, skin: 0xb08a58, spine: 0x6a4a2a, horn: 0xf0e0c0 },
  bat: { eye: 0xff2a40, skin: 0x3a2e36, spine: 0x1a1418, horn: 0xe8e0d8 },
  squid: { eye: 0x40ffd0, skin: 0x3a4a6a, spine: 0x7ad8ff, horn: 0x2a3a5a },
  spikeblob: { eye: 0xd0ff30, skin: 0x6ab83a, spine: 0xb8ff50 },
}
export const isBeast = (k: EnemyKind) => k in BEASTS

function boneOf(model: THREE.Object3D, re: RegExp) { let b: THREE.Object3D | null = null; model.traverse((o) => { if (!b && (o as THREE.Bone).isBone && re.test(o.name)) b = o }); return b as THREE.Object3D | null }
/** 한 조각의 꼭짓점 세계 좌표 (뼈대 기본 자세) */
function pointsOf(m: THREE.Mesh) {
  const pts: THREE.Vector3[] = [], v = new THREE.Vector3(), n = m.geometry.attributes.position.count
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 300))) { if ((m as THREE.SkinnedMesh).isSkinnedMesh) (m as THREE.SkinnedMesh).getVertexPosition(i, v); else v.fromBufferAttribute(m.geometry.attributes.position, i); pts.push(v.clone().applyMatrix4(m.matrixWorld)) }
  return pts
}
export function groupPoints(model: THREE.Object3D, re: RegExp) {
  const pts: THREE.Vector3[] = []
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isMesh) return
    const mats = [m.material].flat() as THREE.Material[]
    const pos = m.geometry.attributes.position, idx = m.geometry.index
    const groups = m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }]
    const v = new THREE.Vector3()
    for (const g of groups) {
      if (!re.test(mats[g.materialIndex ?? 0]?.name ?? '')) continue
      for (let i = g.start; i < g.start + g.count; i += 3) {
        const vi = idx ? idx.getX(i) : i
        if (m.isSkinnedMesh) m.getVertexPosition(vi, v); else v.fromBufferAttribute(pos, vi)
        pts.push(v.clone().applyMatrix4(m.matrixWorld))
      }
    }
  })
  return pts
}

export function beastify(kind: EnemyKind, model: THREE.Object3D, height: number) {
  const b = BEASTS[kind]
  if (!b) return
  model.updateMatrixWorld(true)
  const head = boneOf(model, /^Head$/) ?? boneOf(model, /Head/) ?? model
  const torso = boneOf(model, /^Torso$|^Body$/) ?? model
  // 눈 조각 찾기: 눈 재질 조각, 그리고 드레이크는 뿔 재질 중 아래쪽 조각(눈 흰자)
  const meshes: THREE.Mesh[] = []
  model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh) })
  const nm = (m: THREE.Mesh) => ([m.material].flat()[0] as THREE.Material).name
  const centroid = (m: THREE.Mesh) => { const pts = pointsOf(m); return pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, pts.length)) }
  const small = (m: THREE.Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) < 3000
  // 박쥐·오징어는 눈을 지우면 구멍이 나서, 흰자는 살갗색으로 칠하고 눈동자만 빛나게 해요
  const paint = kind === 'bat' || kind === 'squid'
  const eyeMeshes = paint ? [] : meshes.filter((m) => /Eye_|Tongue/.test(nm(m)) && small(m))
  if (paint) for (const m of meshes) for (const mt of [m.material].flat() as THREE.MeshStandardMaterial[]) {
    if (/Eye_White|Tongue/.test(mt.name)) { mt.color.set(new THREE.Color(b.skin ?? 0x333333).multiplyScalar(0.8)); mt.emissive?.set(0); mt.emissiveIntensity = 0 }
    else if (/Eye_Black/.test(mt.name)) { mt.color.set(b.eye); mt.emissive = new THREE.Color(b.eye); mt.emissiveIntensity = 4 }
  }
  const horns = meshes.filter((m) => /Horn/.test(nm(m)))
  if ((kind === 'drake' || kind === 'sandwyrm') && horns.length > 1) { horns.sort((a, b) => centroid(a).y - centroid(b).y); eyeMeshes.push(horns[0]) }
  const eyePts = eyeMeshes.filter((m) => !/Tongue/.test(nm(m))).flatMap(pointsOf)
  for (const m of eyeMeshes) m.visible = false
  model.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    for (const mt of [m.material].flat() as THREE.MeshStandardMaterial[]) {
      if (/Main/.test(mt.name) && b.skin !== undefined) { mt.color.set(b.skin); mt.roughness = 0.65 }
      else if (/Secondary|Wings/.test(mt.name) && b.spine !== undefined) mt.color.set(new THREE.Color(b.skin ?? 0x333333).multiplyScalar(0.6))
      else if (/Horn/.test(mt.name) && b.horn !== undefined) mt.color.set(b.horn)
    }
  })
  const k = height / 2
  const add = (parent: THREE.Object3D, mesh: THREE.Mesh) => { mesh.castShadow = true; mesh.frustumCulled = false; parent.attach(mesh) }
  // 2) 작게 빛나는 눈: 원래 눈 자리 두 곳 가운데, 조금 안쪽으로
  const glow = new THREE.MeshStandardMaterial({ color: b.eye, emissive: b.eye, emissiveIntensity: 4 })
  const hp = head.getWorldPosition(new THREE.Vector3())
  if (eyePts.length && !paint) {
    const L = eyePts.filter((p) => p.x < hp.x), R = eyePts.filter((p) => p.x >= hp.x)
    for (const side of [L, R]) {
      if (!side.length) continue
      const c = side.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / side.length)
      c.lerp(hp, 0.12)
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.03 * k, 8, 6), glow); e.scale.set(1.7, 0.5, 0.6)
      e.position.copy(c); e.rotation.z = (c.x < hp.x ? -1 : 1) * 0.35
      add(head, e)
    }
  }
  const sp = new THREE.MeshStandardMaterial({ color: b.spine ?? 0x222222, roughness: 0.5, flatShading: true, emissive: kind === 'spikeblob' || kind === 'squid' ? b.spine! : 0, emissiveIntensity: kind === 'spikeblob' || kind === 'squid' ? 0.6 : 0 })
  const hornM = new THREE.MeshStandardMaterial({ color: b.horn ?? 0xd8c8a8, roughness: 0.6 })
  const cone = (len: number, r: number, mat: THREE.Material) => { const g = new THREE.ConeGeometry(r, len, 6); g.translate(0, len / 2, 0); return new THREE.Mesh(g, mat) }
  const tp = torso.getWorldPosition(new THREE.Vector3())
  if (kind === 'drake' || kind === 'sandwyrm') {
    // 등줄기를 따라 늘어선 가시, 머리 뒤로 휜 뿔 두 쌍, 송곳니
    const body = ['Torso', 'Body1', 'Body2', 'Body3', 'Body4'].map((n) => boneOf(model, new RegExp('^' + n + '$'))).filter(Boolean) as THREE.Object3D[]
    for (const bn of body) {
      const p = bn.getWorldPosition(new THREE.Vector3())
      for (let i = 0; i < 2; i++) { const c = cone(0.22 * k * (1 - i * 0.3), 0.06 * k, sp); c.position.copy(p).add(new THREE.Vector3(0, 0.18 * k, -i * 0.12 * k)); c.rotation.x = -0.5; add(bn, c) }
    }
    for (const sx of [-1, 1]) for (const [len, up] of [[0.42, 0.14], [0.28, 0.04]]) {
      const c = cone(len * k, 0.05 * k, hornM); c.position.copy(hp).add(new THREE.Vector3(sx * 0.12 * k, up * k + 0.12 * k, -0.08 * k)); c.rotation.set(-1.0, 0, -sx * 0.35); add(head, c)
    }
    for (const sx of [-1, 1]) { const f = cone(0.07 * k, 0.015 * k, hornM); f.rotation.x = Math.PI; f.position.copy(hp).add(new THREE.Vector3(sx * 0.06 * k, -0.02 * k, 0.24 * k)); add(head, f) }
  } else if (kind === 'bat') {
    // 뾰족 귀, 긴 송곳니, 가슴의 거친 털
    for (const sx of [-1, 1]) { const e = cone(0.32 * k, 0.07 * k, sp); e.position.copy(hp).add(new THREE.Vector3(sx * 0.14 * k, 0.16 * k, 0)); e.rotation.z = -sx * 0.25; add(head, e) }
    for (const sx of [-1, 1]) { const f = cone(0.1 * k, 0.018 * k, hornM); f.rotation.x = Math.PI; f.position.copy(hp).add(new THREE.Vector3(sx * 0.05 * k, -0.04 * k, 0.17 * k)); add(head, f) }
    const furM = new THREE.MeshStandardMaterial({ color: 0x2a2026, roughness: 1, flatShading: true })
    for (let i = 0; i < 7; i++) { const f = cone(0.12 * k, 0.05 * k, furM); f.position.copy(tp).add(new THREE.Vector3((Math.random() - 0.5) * 0.25 * k, (Math.random() - 0.3) * 0.2 * k, 0.12 * k)); f.rotation.set(Math.PI * 0.6, 0, (Math.random() - 0.5)); add(torso, f) }
  } else if (kind === 'squid') {
    // 머리 위 빛나는 촉수 왕관과 등의 발광 반점
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const c = cone(0.3 * k, 0.04 * k, sp); c.position.copy(hp).add(new THREE.Vector3(Math.cos(a) * 0.15 * k, 0.22 * k, Math.sin(a) * 0.15 * k - 0.05 * k)); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); add(head, c) }
    for (let i = 0; i < 8; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.03 * k, 6, 5), glow); d.position.copy(tp).add(new THREE.Vector3((Math.random() - 0.5) * 0.4 * k, (Math.random() - 0.2) * 0.4 * k, -0.18 * k)); add(torso, d) }
  } else if (kind === 'spikeblob') {
    // 반투명한 산성 젤리: 몸 안에 빛나는 핵, 겉에 산성 가시
    model.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const mt of [m.material].flat() as THREE.MeshStandardMaterial[]) if (/Main|Eye_White/.test(mt.name)) { mt.color.set(0x6ab83a); mt.transparent = true; mt.opacity = 0.88; mt.roughness = 0.15; mt.emissive = new THREE.Color(0x3a8a10); mt.emissiveIntensity = 0.5 } })
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 * k, 0), new THREE.MeshStandardMaterial({ color: 0xe0ff60, emissive: 0xa0ff20, emissiveIntensity: 2.5, flatShading: true }))
    core.position.copy(tp).add(new THREE.Vector3(0, 0.15 * k, 0)); add(torso, core)
    for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, up = 0.2 + Math.random() * 0.9; const d = new THREE.Vector3(Math.cos(a) * (1 - up * 0.6), up, Math.sin(a) * (1 - up * 0.6)).normalize(); const c = cone((0.14 + Math.random() * 0.12) * k, 0.03 * k, sp); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); c.position.copy(tp).add(new THREE.Vector3(0, 0.3 * k, 0)).addScaledVector(d, 0.55 * k); add(torso, c) }
    for (let i = 0; i < 6; i++) { const bub = new THREE.Mesh(new THREE.SphereGeometry(0.03 * k * (1 + Math.random()), 6, 5), glow); bub.position.copy(tp).add(new THREE.Vector3((Math.random() - 0.5) * 0.3 * k, 0.05 * k + Math.random() * 0.3 * k, (Math.random() - 0.5) * 0.3 * k)); add(torso, bub) }
  }
}
