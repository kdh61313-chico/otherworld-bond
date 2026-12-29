import * as THREE from 'three'

// 치운 물체의 재질과 그림(텍스처)까지 그래픽 메모리에서 비워요.
// 다른 곳에서 아직 쓰는 재질·그림은 건드리지 않아요.
const forgetters: ((x: unknown) => void)[] = []
/** 재질이나 그림을 목록에 들고 있는 곳이, 비울 때 목록에서도 빼도록 알려 줘요 */
export function onForget(f: (x: unknown) => void) { forgetters.push(f) }

function mats(o: THREE.Object3D): THREE.Material[] {
  const m = (o as THREE.Mesh).material
  return m ? (Array.isArray(m) ? m : [m]) : []
}
function texs(m: THREE.Material): THREE.Texture[] {
  const out: THREE.Texture[] = []
  for (const k in m) { const v = (m as unknown as Record<string, unknown>)[k]; if (v && (v as THREE.Texture).isTexture) out.push(v as THREE.Texture) }
  const u = (m as THREE.ShaderMaterial).uniforms
  if (u) for (const k in u) { const v = u[k]?.value; if (v && (v as THREE.Texture).isTexture) out.push(v as THREE.Texture) }
  return out
}

export function disposeUnshared(root: THREE.Object3D, scene: THREE.Object3D) {
  const liveM = new Set<THREE.Material>(), liveT = new Set<THREE.Texture>()
  scene.traverse((o) => { if (o === root) return; for (const m of mats(o)) { liveM.add(m); for (const t of texs(m)) liveT.add(t) } })
  // root 아래는 traverse에서 건너뛸 수 없으니(이미 떼어 냈다면 scene에 없어요), 떼어 낸 뒤에 부르는 걸 기본으로 해요
  const doneM = new Set<THREE.Material>(), doneT = new Set<THREE.Texture>()
  disposeSkeletons(root)
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry
    if (g && !(o as THREE.InstancedMesh).isInstancedMesh) g.dispose()
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose()
    for (const m of mats(o)) {
      if (liveM.has(m) || doneM.has(m)) continue
      doneM.add(m)
      for (const t of texs(m)) {
        if (liveT.has(t) || doneT.has(t)) continue
        doneT.add(t); t.dispose(); for (const f of forgetters) f(t)
      }
      m.dispose(); for (const f of forgetters) f(m)
    }
  })
}

/** 움직이는 캐릭터의 뼈대 그림(애니메이션용)을 비워요. 모델을 치울 때 꼭 불러야 쌓이지 않아요 */
export function disposeSkeletons(root: THREE.Object3D) {
  const seen = new Set<THREE.Skeleton>()
  root.traverse((o) => { const sk = (o as THREE.SkinnedMesh).skeleton; if (sk && !seen.has(sk)) { seen.add(sk); sk.dispose() } })
}
