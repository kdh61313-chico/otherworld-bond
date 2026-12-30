// 아이템 아이콘: 무기는 실제 3D 모델을 찍은 그림, 나머지는 손으로 그린 그림(SVG)
import * as THREE from 'three'
import { ITEMS } from '../items'
import { JOBS, RARITY_COLOR } from '../data'
import { WEAPON_LOOKS, buildHeld, type Held } from '../char/weapons'

// ───── 무기: 3D 모델 사진 ─────
let R: THREE.WebGLRenderer | null = null
let failed = false
const shots = new Map<string, string>()
const SIZE = 112

function shoot(id: string): string | null {
  if (shots.has(id)) return shots.get(id)!
  if (failed) return null
  const it = ITEMS[id]
  const look = it?.job != null && it.slot != null ? WEAPON_LOOKS[JOBS[it.job].weapons[it.slot].kind]?.[it.look ?? 0] : undefined
  if (!look) return null
  try {
    if (!R) {
      R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
      R.setPixelRatio(1)
      R.setSize(SIZE, SIZE)
      R.outputColorSpace = THREE.SRGBColorSpace
      R.toneMapping = THREE.ACESFilmicToneMapping
      R.toneMappingExposure = 1.15
    }
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8890a0, 2.2))
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(2, 3, 4); scene.add(key)
    const rim = new THREE.DirectionalLight(0xbfe0ff, 2.6); rim.position.set(-3, 1, 3); scene.add(rim)
    const parts = ([look.right, look.left, look.back, look.hands] as (Held | undefined)[]).filter(Boolean) as Held[]
    const root = new THREE.Group()
    parts.forEach((h, i) => {
      const o = buildHeld(h)
      if (!o) return
      const w = new THREE.Group(); w.add(o)
      const b = new THREE.Box3().setFromObject(w), sz = b.getSize(new THREE.Vector3())
      // 길쭉한 무기는 대각선으로 눕혀요 (방패와 같이 있으면 방패 앞에 비스듬히)
      if (sz.y > Math.max(sz.x, sz.z) * 1.6) w.rotation.z = -Math.PI / 4
      else w.rotation.y = 0.5
      if (parts.length > 1) w.position.x = i === 0 ? 0.12 : -0.12
      if (parts.length > 1) w.position.z = i === 0 ? 0.3 : 0
      root.add(w)
    })
    if (!root.children.length) return null
    const box = new THREE.Box3().setFromObject(root)
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3())
    root.position.sub(c)
    scene.add(root)
    const half = Math.max(s.x, s.y) * 0.56
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, -10, 10)
    cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0)
    R.render(scene, cam)
    const url = R.domElement.toDataURL('image/png')
    shots.set(id, url)
    return url
  } catch {
    failed = true
    return null
  }
}

// ───── 그 밖의 물건: 손그림 ─────
const G = (a: string, b: string, id: string) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`
const SH = '<ellipse cx="32" cy="57" rx="17" ry="3.5" fill="#000" opacity="0.28"/>'
let gid = 0
type Art = (u: string) => string
const ART: Record<string, Art> = {
  potion: (u) => `${G('#ff6a5a', '#9a1020', u)}${SH}<path d="M27 8h10v4h-1v8c7 3 12 9 12 17a16 16 0 0 1-32 0c0-8 5-14 12-17v-8h-1z" fill="#e8f0f8" opacity="0.35" stroke="#cfe0ee" stroke-width="1.5"/><path d="M18 37a14 14 0 0 0 28 0c0-2-.4-3.5-1-5H19c-.6 1.5-1 3-1 5z" fill="url(#${u})"/><rect x="26" y="4" width="12" height="7" rx="2" fill="#8a5a32"/><path d="M23 30q4-5 8-6" stroke="#fff" stroke-width="2.5" fill="none" opacity="0.7" stroke-linecap="round"/>`,
  fang: (u) => `${G('#fffaf0', '#c8b890', u)}${SH}<path d="M22 10c12 2 20 14 18 30-1 8-4 13-8 16 1-8-1-16-6-22-4-5-6-12-4-24z" fill="url(#${u})" stroke="#8a7a5a" stroke-width="1.5"/><path d="M26 16q4 10 9 16" stroke="#fff" stroke-width="2" fill="none" opacity="0.8"/>`,
  crystal: (u) => `${G('#e8b8ff', '#5a1a9a', u)}${SH}<path d="M32 4l12 16-4 32H24l-4-32z" fill="url(#${u})" stroke="#2a0a4a" stroke-width="1.5"/><path d="M32 4l-4 16 4 32M32 4l4 16-4 32M20 20h24" stroke="#fff" stroke-width="1" fill="none" opacity="0.45"/><path d="M16 34l6-6 3 22h-6zM48 36l-5-5-3 19h6z" fill="url(#${u})" stroke="#2a0a4a" stroke-width="1.2" opacity="0.9"/>`,
  gem: (u) => `${G('#bff8ff', '#1a7aa8', u)}${SH}<path d="M18 22l7-10h14l7 10-14 28z" fill="url(#${u})" stroke="#0a3a5a" stroke-width="1.5"/><path d="M18 22h28M25 12l7 10 7-10M32 22v28" stroke="#fff" stroke-width="1" fill="none" opacity="0.55"/>`,
  scale: (u) => `${G('#c8d4e0', '#4a5868', u)}${SH}<path d="M32 8c10 6 16 16 14 28-2 10-8 16-14 20-6-4-12-10-14-20-2-12 4-22 14-28z" fill="url(#${u})" stroke="#1a2430" stroke-width="1.6"/><path d="M22 26q10 6 20 0M21 36q11 6 22 0M24 46q8 5 16 0" stroke="#1a2430" stroke-width="1.3" fill="none" opacity="0.6"/>`,
  ingot: (u) => `${G('#e0f0ff', '#6a88a8', u)}${SH}<path d="M12 40l8-16h28l6 16z" fill="url(#${u})" stroke="#2a3a4a" stroke-width="1.5"/><path d="M12 40h42v6H12z" fill="#5a7088"/><path d="M22 28h22" stroke="#fff" stroke-width="2" opacity="0.6"/>`,
  ore: (u) => `${G('#8a8078', '#3a3430', u)}${SH}<path d="M12 44l4-18 12-10 16 4 8 16-6 12H18z" fill="url(#${u})" stroke="#1a1614" stroke-width="1.5"/><circle cx="26" cy="30" r="3" fill="#e8b860"/><circle cx="38" cy="38" r="2.5" fill="#e8b860"/><circle cx="34" cy="24" r="2" fill="#f0d090"/><circle cx="22" cy="42" r="2" fill="#d8a850"/>`,
  stone: (u) => `${G('#a8b0b8', '#485058', u)}${SH}<rect x="12" y="24" width="40" height="20" rx="4" fill="url(#${u})" stroke="#1a2026" stroke-width="1.5" transform="rotate(-12 32 34)"/><path d="M18 30l24-5" stroke="#fff" stroke-width="2" opacity="0.4"/>`,
  hide: (u) => `${G('#b8784a', '#5a3018', u)}${SH}<path d="M14 18l8 2 4-8 6 6 6-6 4 8 8-2-2 10 4 8-6 4 2 10-8-2-6 6-6-6-8 2 2-10-6-4 4-8z" fill="url(#${u})" stroke="#2a1408" stroke-width="1.5"/><path d="M22 28q10 4 20 0M24 38q8 3 16 0" stroke="#e8c090" stroke-width="1.2" fill="none" opacity="0.5" stroke-dasharray="2 2"/>`,
  meat: (u) => `${G('#e87a6a', '#8a2a1a', u)}${SH}<path d="M14 30c0-10 10-18 20-16s14 12 10 20c-3 6-10 8-16 8-8 0-14-4-14-12z" fill="url(#${u})" stroke="#4a1008" stroke-width="1.5"/><path d="M40 38l10 10" stroke="#f4ead8" stroke-width="5" stroke-linecap="round"/><circle cx="51" cy="51" r="3.5" fill="#f4ead8"/><circle cx="48" cy="53" r="3" fill="#f4ead8"/><path d="M20 26q8-6 16-2" stroke="#fff" stroke-width="2" fill="none" opacity="0.5"/>`,
  fish: (u) => `${G('#e8f4ff', '#6a8aa8', u)}${SH}<path d="M8 32c8-12 26-14 38-4l10-8-2 12 2 12-10-8C34 46 16 44 8 32z" fill="url(#${u})" stroke="#2a3a4a" stroke-width="1.5"/><circle cx="17" cy="30" r="2.2" fill="#1a1a1a"/><path d="M26 24q4 8 0 16M32 24q4 8 0 16" stroke="#4a6a88" stroke-width="1.2" fill="none" opacity="0.7"/>`,
  leaf: (u) => `${G('#9ae07a', '#2a6a2a', u)}${SH}<path d="M14 50C10 30 22 12 50 10c2 26-12 40-36 40z" fill="url(#${u})" stroke="#143a14" stroke-width="1.5"/><path d="M14 50L44 18M24 40l-2-10M30 34l8 0M34 28l-2-8" stroke="#e8ffd8" stroke-width="1.3" fill="none" opacity="0.7"/>`,
  moonleaf: (u) => `${G('#d8f0ff', '#4a7aa8', u)}${SH}<path d="M14 50C10 30 22 12 50 10c2 26-12 40-36 40z" fill="url(#${u})" stroke="#1a3a5a" stroke-width="1.5"/><path d="M14 50L44 18" stroke="#fff" stroke-width="1.4" opacity="0.8"/><circle cx="46" cy="44" r="5" fill="#fff8c8" opacity="0.85"/>`,
  coral: (u) => `${G('#ff8a7a', '#b02a2a', u)}${SH}<path d="M30 54V34l-10-8V14M30 40l12-10V16M30 34l-4-14M42 30l6-6M20 26l-6-4" stroke="url(#${u})" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  drop: (u) => `${G('#f0fcff', '#5ab0e0', u)}${SH}<path d="M32 6c8 14 16 22 16 32a16 16 0 0 1-32 0c0-10 8-18 16-32z" fill="url(#${u})" stroke="#1a5a8a" stroke-width="1.5"/><path d="M24 38q0-8 6-12" stroke="#fff" stroke-width="3" fill="none" opacity="0.8" stroke-linecap="round"/>`,
  pearl: (u) => `<defs><radialGradient id="${u}" cx="0.35" cy="0.3"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#e0e8f0"/><stop offset="1" stop-color="#8aa0b8"/></radialGradient></defs>${SH}<path d="M14 48q18 10 36 0l-4-6H18z" fill="#c8a878" stroke="#6a4a28" stroke-width="1.2"/><circle cx="32" cy="32" r="14" fill="url(#${u})" stroke="#5a6a7a" stroke-width="1.2"/>`,
  mug: (u) => `${G('#a87048', '#5a3418', u)}${SH}<rect x="14" y="20" width="26" height="32" rx="3" fill="url(#${u})" stroke="#2a1408" stroke-width="1.5"/><path d="M40 26h6a6 6 0 0 1 0 14h-6" stroke="#5a3418" stroke-width="4" fill="none"/><path d="M12 22c2-8 30-8 30 0 0 4-30 4-30 0z" fill="#f8f0e0"/><path d="M14 30h26M14 44h26" stroke="#c8a060" stroke-width="2"/>`,
  totem: (u) => `${G('#c89060', '#6a4020', u)}${SH}<rect x="20" y="8" width="24" height="46" rx="3" fill="url(#${u})" stroke="#2a1408" stroke-width="1.5"/><circle cx="27" cy="18" r="3" fill="#1a0a04"/><circle cx="37" cy="18" r="3" fill="#1a0a04"/><path d="M26 27h12M24 36l8 4 8-4M26 46h12" stroke="#1a0a04" stroke-width="2" fill="none"/><path d="M14 14l6 4M50 14l-6 4" stroke="#c82a2a" stroke-width="3"/>`,
  ring: (u) => `${G('#fff0a0', '#b8861a', u)}${SH}<ellipse cx="32" cy="38" rx="15" ry="12" fill="none" stroke="url(#${u})" stroke-width="5"/><path d="M26 20l6-8 6 8-6 6z" fill="#9ae0ff" stroke="#1a5a8a" stroke-width="1.2"/>`,
  kite: (u) => `${G('#ff7a6a', '#b0201a', u)}<path d="M32 6l16 20-16 26-16-26z" fill="url(#${u})" stroke="#4a0a08" stroke-width="1.5"/><path d="M32 6v46M16 26h32" stroke="#ffd8c8" stroke-width="1.2"/><path d="M32 52q-6 4 0 6t0 6" stroke="#6a4a28" stroke-width="1.2" fill="none"/>`,
  scroll: (u) => `${G('#f8ecd0', '#c8a870', u)}${SH}<rect x="14" y="14" width="36" height="34" rx="2" fill="url(#${u})" stroke="#6a4a28" stroke-width="1.5"/><rect x="10" y="10" width="44" height="7" rx="3.5" fill="#a87a4a" stroke="#4a2a10" stroke-width="1.2"/><rect x="10" y="46" width="44" height="7" rx="3.5" fill="#a87a4a" stroke="#4a2a10" stroke-width="1.2"/><path d="M20 24h24M20 30h20M20 36h24" stroke="#6a4a28" stroke-width="1.5" opacity="0.6"/>`,
  letter: (u) => `${G('#f8f0e0', '#d0c0a0', u)}${SH}<rect x="10" y="18" width="44" height="30" rx="2" fill="url(#${u})" stroke="#6a5030" stroke-width="1.5"/><path d="M10 18l22 16 22-16" stroke="#6a5030" stroke-width="1.5" fill="none"/><circle cx="32" cy="34" r="5" fill="#b02a2a" stroke="#5a0a0a" stroke-width="1"/>`,
  map: (u) => `${G('#f0dcb0', '#b89058', u)}${SH}<path d="M8 16l14-4 20 4 14-4v36l-14 4-20-4-14 4z" fill="url(#${u})" stroke="#5a3a18" stroke-width="1.5"/><path d="M22 12v36M42 16v36" stroke="#5a3a18" stroke-width="1" opacity="0.6"/><path d="M14 36q8-10 14-2t14-8" stroke="#2a6a8a" stroke-width="1.5" fill="none"/><path d="M44 28l4 4m0-4l-4 4" stroke="#b02a2a" stroke-width="2"/>`,
  book: (u) => `${G('#8a5a3a', '#3a2010', u)}${SH}<rect x="14" y="10" width="34" height="42" rx="3" fill="url(#${u})" stroke="#1a0a04" stroke-width="1.5"/><rect x="18" y="12" width="28" height="38" fill="#f0e4c8"/><rect x="14" y="10" width="7" height="42" fill="#6a3a1a"/><path d="M26 22h14M26 28h12M26 34h14" stroke="#6a4a28" stroke-width="1.3"/>`,
  crate: (u) => `${G('#c89a68', '#6a4628', u)}${SH}<rect x="12" y="18" width="40" height="34" rx="2" fill="url(#${u})" stroke="#2a1608" stroke-width="1.6"/><path d="M12 30h40M12 42h40M12 18l40 34" stroke="#2a1608" stroke-width="1.4" opacity="0.7"/>`,
  shield: (u) => `${G('#e0e8f0', '#5a6a80', u)}${SH}<path d="M32 6l20 6v16c0 14-10 22-20 28-10-6-20-14-20-28V12z" fill="url(#${u})" stroke="#1a2430" stroke-width="1.6"/><path d="M32 16l6 10-6 4-6-4z" fill="#d8dce8" stroke="#3a4a5a"/><path d="M22 30q10 10 20 0" stroke="#3a4a5a" stroke-width="2" fill="none"/>`,
  bell: (u) => `${G('#e8c870', '#8a6018', u)}${SH}<path d="M20 44c0-14 2-28 12-28s12 14 12 28h4v4H16v-4z" fill="url(#${u})" stroke="#3a2808" stroke-width="1.5"/><circle cx="32" cy="12" r="4" fill="none" stroke="#3a2808" stroke-width="2"/><circle cx="32" cy="52" r="3" fill="#5a4010"/>`,
  token: (u) => `${G('#d83a2a', '#6a0a08', u)}${SH}<rect x="18" y="8" width="28" height="44" rx="5" fill="url(#${u})" stroke="#2a0404" stroke-width="1.6"/><circle cx="32" cy="14" r="2.5" fill="#1a0404"/><path d="M26 24h12M32 24v18M26 34h12" stroke="#f0c060" stroke-width="2.2"/>`,
  spike: (u) => `${G('#9aa0a8', '#30343a', u)}${SH}<path d="M30 6h4l2 40-4 10-4-10z" fill="url(#${u})" stroke="#14181c" stroke-width="1.4"/><rect x="24" y="10" width="16" height="5" rx="1" fill="#4a4e54"/>`,
  sealstone: (u) => `${G('#6a5a78', '#241c2c', u)}${SH}<path d="M14 18l18-10 18 10v26L32 56 14 44z" fill="url(#${u})" stroke="#0a060c" stroke-width="1.5"/><path d="M24 26h16l-8 16z" fill="none" stroke="#c07aff" stroke-width="2"/><circle cx="32" cy="31" r="3" fill="#e0b0ff"/>`,
  bowl: (u) => `${G('#e8a860', '#8a4a18', u)}${SH}<path d="M10 30h44c0 14-10 22-22 22S10 44 10 30z" fill="#6a3a1a" stroke="#2a1408" stroke-width="1.5"/><ellipse cx="32" cy="30" rx="22" ry="6" fill="url(#${u})"/><circle cx="26" cy="29" r="3" fill="#a84a28"/><circle cx="36" cy="30" r="2.5" fill="#5aa040"/><path d="M26 18q2-6 0-10M34 18q2-6 0-10" stroke="#fff" stroke-width="1.6" fill="none" opacity="0.6"/>`,
  dumpling: (u) => `${G('#fffaf0', '#d8c8a8', u)}${SH}<path d="M10 44c0-14 10-26 22-26s22 12 22 26z" fill="url(#${u})" stroke="#8a7a5a" stroke-width="1.5"/><path d="M18 28q2 6 4 0t4 0 4 0 4 0 4 0 4 0" stroke="#8a7a5a" stroke-width="1.3" fill="none"/><path d="M8 44h48" stroke="#6a3a1a" stroke-width="3"/>`,
  cup: (u) => `${G('#f0f8f0', '#9ab8a8', u)}${SH}<path d="M14 26h32l-4 24H18z" fill="url(#${u})" stroke="#2a4a3a" stroke-width="1.5"/><ellipse cx="30" cy="26" rx="16" ry="4" fill="#8ac070"/><path d="M24 18q2-6 0-10M32 18q2-6 0-10" stroke="#fff" stroke-width="1.6" fill="none" opacity="0.6"/>`,
  bread: (u) => `${G('#f0c070', '#a8601a', u)}${SH}<path d="M10 40c0-14 10-22 22-22s22 8 22 22c0 6-44 6-44 0z" fill="url(#${u})" stroke="#5a2a08" stroke-width="1.5"/><path d="M22 26l-4 8M32 24v10M42 26l4 8" stroke="#6a3a10" stroke-width="2"/><path d="M40 16q6-4 10 2" stroke="#f0b020" stroke-width="3" fill="none"/>`,
  skewer: (u) => `${G('#e8c890', '#8a6030', u)}${SH}<path d="M6 54L58 10" stroke="#8a6a40" stroke-width="2.5"/><path d="M14 40c6-10 20-14 30-8l6-4-2 8 2 8-6-4c-10 8-24 6-30 0z" fill="url(#${u})" stroke="#3a2008" stroke-width="1.4"/><path d="M22 36l4 4M30 32l4 4" stroke="#5a3010" stroke-width="2"/>`,
  helm: (u) => `${G('#d8e0e8', '#4a5868', u)}${SH}<path d="M14 40c0-16 8-28 18-28s18 12 18 28v8H14z" fill="url(#${u})" stroke="#1a2430" stroke-width="1.6"/><path d="M14 36h36v6H14z" fill="#3a4858"/><path d="M30 24h4v20h-4z" fill="#2a3440"/><path d="M32 12V4" stroke="#c83a2a" stroke-width="4" stroke-linecap="round"/>`,
  circlet: (u) => `${G('#f0f8ff', '#8aa8c8', u)}${SH}<ellipse cx="32" cy="36" rx="20" ry="9" fill="none" stroke="url(#${u})" stroke-width="4"/><path d="M24 28q8-14 16 0M18 30q-2-8 4-10M46 30q2-8-4-10" stroke="#a8e0a0" stroke-width="2.5" fill="none"/><circle cx="32" cy="27" r="3" fill="#bff0ff"/>`,
  crown: (u) => `${G('#ff9a8a', '#b03a3a', u)}${SH}<path d="M12 46l-2-24 10 10 6-16 6 12 6-12 6 16 10-10-2 24z" fill="url(#${u})" stroke="#5a1010" stroke-width="1.5"/><circle cx="32" cy="38" r="3.5" fill="#fff4f0"/>`,
  armor: (u) => `${G('#d0d8e0', '#4a5868', u)}${SH}<path d="M18 12l6 4h16l6-4 10 8-4 10-4-2v24H16V28l-4 2-4-10z" fill="url(#${u})" stroke="#1a2430" stroke-width="1.6"/><path d="M24 16q8 8 16 0M32 22v30M20 36h24" stroke="#2a3440" stroke-width="1.6" fill="none"/>`,
  robe: (u) => `${G('#6aa8d8', '#1a4a7a', u)}${SH}<path d="M20 10l12 8 12-8 10 10-6 6v28H16V26l-6-6z" fill="url(#${u})" stroke="#0a1a2a" stroke-width="1.6"/><path d="M26 14l6 16 6-16M18 36h28" stroke="#f0e0a0" stroke-width="2" fill="none"/>`,
  cloak: (u) => `${G('#9ab0a8', '#3a4a48', u)}${SH}<path d="M22 10h20l4 8c6 10 8 24 6 36H12c-2-12 0-26 6-36z" fill="url(#${u})" stroke="#141c1a" stroke-width="1.6"/><path d="M24 14q8 6 16 0" stroke="#e0c060" stroke-width="2.5" fill="none"/><path d="M26 30l-4 22M38 30l4 22" stroke="#141c1a" stroke-width="1.2" opacity="0.5"/>`,
  fur: (u) => `${G('#c8a070', '#5a3a20', u)}${SH}<path d="M18 12l6 4h16l6-4 10 8-4 10-4-2v24H16V28l-4 2-4-10z" fill="url(#${u})" stroke="#2a1408" stroke-width="1.6"/><path d="M14 20q4 4 8 0t8 0 8 0 8 0 8 0" stroke="#f0e0c8" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  necklace: (u) => `${G('#fff4c0', '#b8901a', u)}${SH}<path d="M14 12q18 36 36 0" stroke="url(#${u})" stroke-width="2.5" fill="none"/><circle cx="32" cy="40" r="7" fill="#e8f4ff" stroke="#6a7a8a" stroke-width="1.5"/><circle cx="30" cy="38" r="2" fill="#fff"/>`,
  pin: (u) => `${G('#9ae0b8', '#1a7a5a', u)}${SH}<path d="M14 52L44 14" stroke="#c8a040" stroke-width="3" stroke-linecap="round"/><circle cx="46" cy="12" r="7" fill="url(#${u})" stroke="#0a3a2a" stroke-width="1.4"/><path d="M42 20l8 6" stroke="#e8f0e8" stroke-width="2"/>`,
  chair: (u) => `${G('#c89a68', '#6a4628', u)}${SH}<rect x="18" y="8" width="28" height="26" rx="2" fill="url(#${u})" stroke="#2a1608" stroke-width="1.5"/><rect x="14" y="32" width="36" height="6" fill="#8a6038" stroke="#2a1608" stroke-width="1.3"/><path d="M18 38v16M46 38v16" stroke="#5a3a18" stroke-width="4"/>`,
  pouch: (u) => `${G('#b88a5a', '#5a3a1a', u)}${SH}<path d="M22 18h20l-2 6c8 4 12 12 10 20-2 8-10 10-18 10s-16-2-18-10c-2-8 2-16 10-20z" fill="url(#${u})" stroke="#2a1408" stroke-width="1.5"/><path d="M22 22q10 4 20 0" stroke="#e8c060" stroke-width="2.5" fill="none"/>`,
  sword: (u) => `${G('#f0f4f8', '#7a8898', u)}${SH}<path d="M46 8l10 0 0 10L26 48l-10-10z" fill="url(#${u})" stroke="#1a2430" stroke-width="1.5"/><path d="M12 36l16 16M18 46l-8 8" stroke="#6a4a28" stroke-width="5" stroke-linecap="round"/>`,
}
const CRYSTAL_TINT: Record<string, [string, string]> = { cave_gem: ['#bff8ff', '#1a7aa8'], mutant_shard: ['#f0a8ff', '#6a1a8a'], moon_shard: ['#e8f6ff', '#3a6aa8'], crystal: ['#e8c8ff', '#5a2aa8'] }

function artKey(id: string): string {
  const it = ITEMS[id]
  if (!it) return 'pouch'
  if (id === 'potion') return 'potion'
  if (id.startsWith('fur_')) return 'chair'
  const n = it.name
  if (it.type === 'food') return /만두/.test(n) ? 'dumpling' : /차|물/.test(n) ? 'cup' : /빵/.test(n) ? 'bread' : /구이/.test(n) ? 'skewer' : 'bowl'
  if (it.type === 'armor') {
    if (it.gear === 'head') return /관$/.test(n) ? 'crown' : /머리띠/.test(n) ? 'circlet' : 'helm'
    if (it.gear === 'body') return /망토/.test(n) ? 'cloak' : /가죽|외투/.test(n) ? 'fur' : /복|옷|도포|로브/.test(n) && !/갑옷/.test(n) ? 'robe' : 'armor'
    return /비녀/.test(n) ? 'pin' : /반지/.test(n) ? 'ring' : /종/.test(n) ? 'bell' : /송곳니/.test(n) ? 'fang' : 'necklace'
  }
  const byId: Record<string, string> = {
    wolf_fang: 'fang', mutant_shard: 'crystal', moon_shard: 'crystal', crystal: 'crystal', cave_gem: 'gem', iron_plate: 'scale', mithril: 'ingot', ore: 'ore', whetstone: 'stone',
    hide: 'hide', meat: 'meat', fish: 'fish', herb: 'leaf', moonleaf: 'moonleaf', coral: 'coral', elf_dew: 'drop', tide_pearl: 'pearl', ale_mug: 'mug',
    beast_totem: 'totem', lost_ring: 'ring', sylvia_ring: 'ring', red_kite: 'kite', lost_crate: 'crate', fin_box: 'crate', knight_shield: 'shield',
    bell_clapper: 'bell', old_map: 'map', c4_note: 'scroll', c4_letter: 'letter', c5_order: 'letter', c6_letter: 'letter', orban_note: 'book', crystal_north: 'crystal', crystal_west: 'crystal', nadia_map: 'map',
    c4_token: 'token', c6_spike: 'spike', c7_shard: 'sealstone',
  }
  if (byId[id]) return byId[id]
  return /편지|밀서|지령/.test(n) ? 'letter' : /쪽지|문서/.test(n) ? 'scroll' : /지도/.test(n) ? 'map' : /수첩|책/.test(n) ? 'book' : /상자|깡통/.test(n) ? 'crate' : /반지/.test(n) ? 'ring' : 'pouch'
}

function svgFor(id: string) {
  const k = artKey(id), u = `ig${++gid}`
  let body = ART[k](u)
  const tint = CRYSTAL_TINT[id]
  if (tint && k !== 'gem') body = body.replace('#e8b8ff', tint[0]).replace('#5a1a9a', tint[1])
  return `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${body}</svg>`
}

/** 아이템 그림 (희귀도 색 테두리가 있는 작은 칸) */
export function itemIcon(id: string, cls = '') {
  const it = ITEMS[id]
  const rc = it ? RARITY_COLOR[it.rarity] : '#888'
  let inner = ''
  if (it?.type === 'weapon') { const url = shoot(id); inner = url ? `<img src="${url}" alt="" draggable="false">` : `<svg viewBox="0 0 64 64" width="100%" height="100%">${ART.sword(`ig${++gid}`)}</svg>` }
  else inner = svgFor(id)
  return `<span class="iic ${cls}" style="--rc:${rc}">${inner}</span>`
}
