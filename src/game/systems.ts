import { dailyHook } from './extras'
// 생활·탈것·내 집·사진 모드·업적 확인
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { src } from '../world/kit'
import { heightAt, pathDist, PLACES, CITY_R, fbm, seaD } from '../world/terrain'
import { CORE as BOUNDS } from '../world/continent'
import { SPOTS, HOME_YAW } from '../world/city'
import { ITEMS, addItem, removeItem, itemCount } from '../items'
import { NODE_DROPS, MOUNTS, FURNITURE, ACHIEVEMENTS, lifeLevel, type NodeKind } from '../content'
import type { Game } from './game'

const BASE = import.meta.env.BASE_URL

const VEIN_G = new THREE.OctahedronGeometry(0.22), VEIN_M = new THREE.MeshStandardMaterial({ color: 0xc8a0ff, emissive: 0x5a2a90, roughness: 0.3 }), SPARK_G = new THREE.SphereGeometry(0.09, 8, 6)
const SPARKLE = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.9, depthWrite: false })
export interface GatherNode { kind: NodeKind; pos: THREE.Vector3; mesh: THREE.Object3D; ready: number; cell?: string }

// 내 집: 도시와 멀리 떨어진 곳에 방 하나 (들어가면 그리로 옮겨요)
export const HOME = { x: -60000, z: 0, w: 14, d: 12 } // 지도 밖 먼 곳
// 동쪽 큰길가의 벽돌집이 내 집이에요. 그 집 문 앞에 표지가 있어요
export const HOME_DOOR = SPOTS.home.clone()

export class Systems {
  nodes: GatherNode[] = []
  nodeGroup = new THREE.Group()
  private mount: { id: string; root: THREE.Object3D; mixer: THREE.AnimationMixer | null; acts: Record<string, THREE.AnimationAction>; cur: string; height: number } | null = null
  private mountCache = new Map<string, Promise<{ obj: THREE.Object3D; clips: THREE.AnimationClip[] }>>()
  private achT = 0
  homeGroup = new THREE.Group()
  inHome = false
  private homeBack = new THREE.Vector3()
  editing = false
  private ghost: THREE.Object3D | null = null
  private pick = 0
  photo: { el: HTMLElement; yaw: number; pitch: number; dist: number; h: number; filter: string } | null = null

  constructor(private g: Game) {
    g.scene.add(this.nodeGroup)
    this.spawnNodes()
    this.spawnDeer().catch(() => {})
    this.stableHorses().catch(() => {})
    g.scene.add(this.homeGroup)
    this.buildHome()
    this.buildDoor()
    // 꾸미기 중에는 1·2·F·X 키를 먼저 가로채요
    addEventListener('keydown', (e) => { if (this.editing && !e.repeat && this.editKey(e.code)) { e.preventDefault(); e.stopImmediatePropagation() } }, true)
  }

  /** 채집 지점 하나를 만들어요 (들판 곳곳에 이어서 놓을 때도 써요) */
  addNode(kind: NodeKind, x: number, z: number, y0?: number): GatherNode {
    const sparkle = SPARKLE
      const y = y0 ?? heightAt(x, z)
      const m = new THREE.Group()
      let body: THREE.Object3D
      if (kind === 'herb') body = src('nature.glb', 'Plant_1').clone()
      else if (kind === 'ore') {
        body = src('nature.glb', 'Rock_Medium_2').clone(); body.scale.setScalar(0.55)
        const vein = new THREE.Mesh(VEIN_G, VEIN_M)
        vein.position.set(0.25, 0.55, 0.1); m.add(vein)
      } else {
        body = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshStandardMaterial({ color: 0x3f8fc0, transparent: true, opacity: 0.7, roughness: 0.1 }))
        body.rotation.x = -Math.PI / 2; body.position.y = 0.05
      }
      m.add(body)
      const sp = new THREE.Mesh(SPARK_G, sparkle)
      sp.position.y = 1.1; sp.name = 'spark'
      m.add(sp)
      m.position.set(x, y, z)
      this.nodeGroup.add(m)
      const node: GatherNode = { kind, pos: new THREE.Vector3(x, y, z), mesh: m, ready: 0 }
      this.nodes.push(node)
      return node
      }

  removeNode(n: GatherNode) {
    this.nodeGroup.remove(n.mesh)
    const i = this.nodes.indexOf(n); if (i >= 0) this.nodes.splice(i, 1)
  }
  // ───── 채집 ─────
  private spawnNodes() {
    let seed = 41
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const add = (kind: NodeKind, x: number, z: number) => this.addNode(kind, x, z)
    const free = (x: number, z: number) => Math.hypot(x, z) > CITY_R + 10 && seaD(x, z) < -6 && pathDist(x, z) > 4 && Math.hypot(x - PLACES.portal.x, z - PLACES.portal.y) > 20
    for (let n = 0, t = 0; n < 70 && t < 3000; t++) {
      const x = BOUNDS.minX + 20 + rand() * (BOUNDS.maxX - BOUNDS.minX - 40), z = BOUNDS.minZ + 20 + rand() * (BOUNDS.maxZ - BOUNDS.minZ - 40)
      if (!free(x, z) || heightAt(x, z) > 14) continue
      add(fbm(x * 0.02 + 3, z * 0.02) > 0.48 || rand() < 0.6 ? 'herb' : 'ore', x, z); n++
    }
    // 광석: 유적·굴 근처에 더
    for (const c of [PLACES.portal, PLACES.den, PLACES.dragon]) for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2, r = 24 + rand() * 18
      add('ore', c.x + Math.cos(a) * r, c.y + Math.sin(a) * r)
    }
    // 낚시터: 국경 마을 연못, 들판 물웅덩이
    add('fish', PLACES.border.x + 12, PLACES.border.y + 30)
    add('fish', -205, 60)
    add('fish', -70, -60)
  }

  nearNode() {
    const p = this.g.player.pos
    let best: GatherNode | null = null, bd = 2.6
    for (const n of this.nodes) {
      if (n.ready > this.g.time) continue
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z)
      if (d < (n.kind === 'fish' ? 3.2 : bd)) { best = n; bd = d }
    }
    return best
  }

  gather(n: GatherNode) {
    const s = this.g.save
    const d = NODE_DROPS[n.kind]
    this.g.player.avatar.play('interact', true)
    const lv = lifeLevel(s.life!.gather)
    const amount = 1 + (Math.random() < lv * 0.06 ? 1 : 0)
    this.g.give(d.item, amount)
    if (d.rare && Math.random() < d.rareP + lv * 0.01) this.g.give(d.rare, 1)
    s.life!.gather += n.kind === 'fish' ? 5 : 3
    dailyHook.fn?.('gather')
    s.life!.count++
    n.ready = this.g.time + (n.kind === 'fish' ? 20 : 90)
    n.mesh.visible = n.kind === 'fish'
    this.g.hint('life', '모은 재료는 메뉴 → 생활에서 물약, 장비, 음식으로 만들 수 있어요')
  }

  // ───── 들판 사슴 길들이기 ─────
  deer: { root: THREE.Object3D; mixer: THREE.AnimationMixer; pos: THREE.Vector3; home: THREE.Vector3; t: number; away: number; dir: number }[] = []
  private async spawnDeer() {
    const { obj, clips } = await this.loadMount('stag')
    const spots: [number, number][] = [[-60, 70], [-120, 95], [-200, -40], [-250, 120], [-90, -110], [-30, 120]]
    for (const [x, z] of spots) {
      const root = SkeletonUtils.clone(obj)
      const box = new THREE.Box3().setFromObject(root)
      root.scale.multiplyScalar(1.6 / (box.max.y - box.min.y))
      root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
      const wrap = new THREE.Group(); wrap.add(root)
      const pos = new THREE.Vector3(x, heightAt(x, z), z)
      wrap.position.copy(pos)
      this.g.scene.add(wrap)
      const mixer = new THREE.AnimationMixer(root)
      const idle = clips.find((c) => /idle|eat/i.test(c.name)) ?? clips[0]
      if (idle) mixer.clipAction(idle).play()
      mixer.setTime(Math.random() * 3)
      this.deer.push({ root: wrap, mixer, pos, home: pos.clone(), t: 0, away: 0, dir: Math.random() * 6 })
    }
  }
  nearDeer() {
    if (this.g.save.mounts?.includes('stag')) return null
    const p = this.g.player.pos
    return this.deer.find((d) => d.root.visible && Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < 3.5) ?? null
  }
  tameDeer(d: (typeof this.deer)[number]) {
    const s = this.g.save
    if (itemCount(s, 'herb') < 3) { this.g.toast('사슴이 경계해요. 들풀 3개를 건네 보세요'); return }
    removeItem(s, 'herb', 3)
    this.g.player.avatar.play('interact', true)
    if (Math.random() < 0.45) {
      s.mounts = [...(s.mounts ?? []), 'stag']
      this.g.fx.ring(d.pos, 0xffe9a0, 2.5, 0.6)
      this.g.hud.banner('들판 사슴을 길들였어요', '메뉴 → 탈것·집에서 고르고 G로 타요')
      d.root.visible = false
    } else {
      this.g.toast('사슴이 들풀만 먹고 달아났어요… 다시 찾아가 보세요')
      d.away = this.g.time + 40
      d.root.visible = false
    }
  }
  private updateDeer(dt: number) {
    const p = this.g.player.pos
    for (const d of this.deer) {
      if (!d.root.visible) {
        if (d.away && this.g.time > d.away && !this.g.save.mounts?.includes('stag')) { d.root.visible = true; d.away = 0; d.pos.copy(d.home) }
        continue
      }
      const dist = Math.hypot(d.pos.x - p.x, d.pos.z - p.z)
      if (dist > 90) continue
      d.mixer.update(dt)
      // 천천히 풀 뜯으며 돌아다니기
      d.t -= dt
      if (d.t < 0) { d.t = 4 + Math.random() * 6; d.dir += (Math.random() - 0.5) * 2 }
      if (d.t > 3) {
        const nx = d.pos.x + Math.sin(d.dir) * dt * 0.8, nz = d.pos.z + Math.cos(d.dir) * dt * 0.8
        if (Math.hypot(nx - d.home.x, nz - d.home.z) < 12) { d.pos.x = nx; d.pos.z = nz } else d.dir += Math.PI
      }
      d.pos.y = heightAt(d.pos.x, d.pos.z)
      d.root.position.copy(d.pos)
      d.root.rotation.y = d.dir
    }
  }

  // 마구간 말 세 마리: 여물을 먹거나 꼬리를 흔들며 서 있어요
  private stableMixers: THREE.AnimationMixer[] = []
  private async stableHorses() {
    const { obj, clips } = await this.loadMount('horse')
    const spots: [number, number, number][] = [[-89.5, 13, 0.2], [-85, 12.6, -0.15], [-80.5, 13.2, 0.1]]
    for (const [x, z, ry] of spots) {
      const root = SkeletonUtils.clone(obj)
      const box = new THREE.Box3().setFromObject(root)
      root.scale.multiplyScalar(1.75 / (box.max.y - box.min.y))
      root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
      root.position.set(x, this.g.world.groundAt(x, z), z); root.rotation.y = ry
      this.g.scene.add(root)
      if (clips.length) {
        const mx = new THREE.AnimationMixer(root)
        const c = clips.find((c) => /eat|graze|idle/i.test(c.name)) ?? clips.find((c) => !/death|die/i.test(c.name)) ?? clips[0]
        const a = mx.clipAction(c); a.play(); a.time = Math.random() * c.duration
        this.stableMixers.push(mx)
      }
      this.g.world.colliders.push({ x, z, r: 1.1 })
    }
  }

  // ───── 탈것 ─────
  private loadMount(id: string) {
    let p = this.mountCache.get(id)
    if (!p) {
      const def = MOUNTS.find((m) => m.id === id)!
      const url = `${BASE}assets/mounts/${def.file}`
      p = def.file.endsWith('.fbx')
        ? new FBXLoader().loadAsync(url).then((o) => ({ obj: o as THREE.Object3D, clips: (o as THREE.Object3D & { animations: THREE.AnimationClip[] }).animations }))
        : new GLTFLoader().loadAsync(url).then((gl) => ({ obj: gl.scene, clips: gl.animations }))
      this.mountCache.set(id, p)
    }
    return p
  }

  async toggleMount() {
    const g = this.g, s = g.save
    if (this.mount) return this.dismount()
    if (this.inHome || g.world.inDungeon(g.player.pos.x)) { g.toast('여기서는 탈것을 부를 수 없어요'); return }
    const id = s.mount ?? s.mounts?.[0]
    if (!id) { g.toast('아직 탈것이 없어요. 1장을 마치면 오르반이 말을 줘요'); return }
    if (g.player.inCombatT > 0) { g.toast('싸우는 중에는 탈것을 부를 수 없어요'); return }
    const def = MOUNTS.find((m) => m.id === id)!
    const { obj, clips } = await this.loadMount(id)
    const root = SkeletonUtils.clone(obj)
    // 크기 맞추기: 등 높이가 약 1.4m
    const box = new THREE.Box3().setFromObject(root)
    const h = box.max.y - box.min.y
    const sc = (id === 'stag' ? 1.9 : 1.75) / h
    root.scale.multiplyScalar(sc)
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false } })
    const wrap = new THREE.Group()
    wrap.add(root)
    g.scene.add(wrap)
    const mixer = clips.length ? new THREE.AnimationMixer(root) : null
    const acts: Record<string, THREE.AnimationAction> = {}
    for (const c of clips) acts[c.name.replace(/^.*\|/, '')] = mixer!.clipAction(c)
    this.mount = { id, root: wrap, mixer, acts, cur: '', height: id === 'stag' ? 0.95 : 0.85 }
    g.player.ride = { speed: def.speed, height: this.mount.height }
    g.fx.ring(g.player.pos, 0xffffff, 2, 0.4)
    g.toast(`${def.name}에 탔어요 (G로 내리기)`)
  }

  dismount() {
    if (!this.mount) return
    this.g.scene.remove(this.mount.root)
    this.mount = null
    this.g.player.ride = null
  }

  private animMount(name: string, dt: number) {
    const m = this.mount!
    // 죽는 동작은 절대 고르지 않아요. 이름이 다른 탈것(달리기 = gallop/run)도 찾아요
    const keys = Object.keys(m.acts).filter((k) => !/death|die|dead/i.test(k))
    const alias: Record<string, string[]> = { run: ['run', 'gallop'], walk: ['walk'], idle: ['idle', 'eat', 'graze'] }
    let key: string | undefined
    for (const n of alias[name] ?? [name]) { key = keys.find((k) => k.toLowerCase() === n) ?? keys.find((k) => k.toLowerCase().includes(n)); if (key) break }
    key ??= keys.find((k) => /idle/i.test(k)) ?? keys[0]
    if (key && key !== m.cur) { m.acts[m.cur]?.fadeOut(0.2); m.acts[key].reset().fadeIn(0.2).play(); m.cur = key }
    if (key) m.acts[key].timeScale = name === 'run' ? Math.max(1, this.g.player.moveSpeed / 10) : 1
    m.mixer?.update(dt)
  }

  // ───── 내 집 ─────
  private buildDoor() {
    const g = new THREE.Group()
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x6a4428, roughness: 0.8 }))
    door.position.y = 1.3
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.08), new THREE.MeshStandardMaterial({ color: 0xe8c77a, emissive: 0x3a2a08 }))
    sign.position.set(0, 3, 0.1)
    g.add(door, sign)
    g.position.set(HOME_DOOR.x, heightAt(HOME_DOOR.x, HOME_DOOR.z), HOME_DOOR.z)
    g.rotation.y = HOME_YAW
    this.g.scene.add(g)
  }

  private buildHome() {
    const H = HOME
    const plank = document.createElement('canvas'); plank.width = 256; plank.height = 256
    const px = plank.getContext('2d')!
    for (let i = 0; i < 8; i++) {
      const l = 52 + ((i * 37) % 17)
      px.fillStyle = `hsl(28, 42%, ${l * 0.62}%)`; px.fillRect(0, i * 32, 256, 32)
      px.fillStyle = 'rgba(40,20,8,.55)'; px.fillRect(0, i * 32, 256, 2)
      px.fillRect(((i * 97) % 200) + 20, i * 32, 2, 32)
      for (let k = 0; k < 14; k++) { px.fillStyle = 'rgba(60,30,10,.12)'; px.fillRect(0, i * 32 + 4 + ((k * 13 + i * 7) % 26), 256, 1) }
    }
    const ft = new THREE.CanvasTexture(plank); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(H.w / 4, H.d / 4); ft.colorSpace = THREE.SRGBColorSpace
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(H.w, H.d), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.75 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = 0.01
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), new THREE.MeshStandardMaterial({ color: 0x7a2a2a, roughness: 1 }))
    rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02
    this.homeGroup.add(rug)
    const wain = new THREE.Mesh(new THREE.BoxGeometry(H.w - 0.02, 1.2, H.d - 0.02), new THREE.MeshStandardMaterial({ color: 0x6a4428, roughness: 0.8, side: THREE.BackSide }))
    wain.position.y = 0.6
    this.homeGroup.add(wain)
    const wallM = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.95, side: THREE.BackSide })
    const walls = new THREE.Mesh(new THREE.BoxGeometry(H.w, 5, H.d), wallM)
    walls.position.y = 2.5
    const beamM = new THREE.MeshStandardMaterial({ color: 0x5a3a22 })
    for (let k = -2; k <= 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(H.w, 0.3, 0.3), beamM); b.position.set(0, 4.8, (k * H.d) / 5); this.homeGroup.add(b) }
    const lamp = new THREE.PointLight(0xffd8a0, 30, 20)
    lamp.position.set(0, 4, 0)
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.6), new THREE.MeshBasicMaterial({ color: 0xbfe2ff }))
    win.position.set(0, 2.6, -H.d / 2 + 0.02)
    this.homeGroup.add(floor, walls, lamp, win)
    this.homeGroup.position.set(H.x, 0, H.z)
    this.refreshFurniture()
  }

  refreshFurniture() {
    const old = this.homeGroup.getObjectByName('fur')
    if (old) this.homeGroup.remove(old)
    const f = new THREE.Group(); f.name = 'fur'
    for (const [id, x, z, r] of this.g.save.house ?? []) {
      const o = this.furnitureMesh(id)
      if (!o) continue
      o.position.set(x, 0, z); o.rotation.y = r
      f.add(o)
    }
    this.homeGroup.add(f)
  }

  private furnitureMesh(id: string) {
    const d = FURNITURE.find((x) => x.id === id)
    if (!d) return null
    const file = /Crate|Wagon/.test(d.asset) ? 'village.glb' : 'nature.glb'
    const o = src(file, d.asset).clone()
    o.scale.multiplyScalar(d.scale ?? 1)
    return o
  }

  enterHome() {
    const p = this.g.player
    this.dismount()
    this.homeBack.copy(p.pos)
    this.inHome = true
    p.pos.set(HOME.x, 0, HOME.z + HOME.d / 2 - 2)
    p.yaw = Math.PI
    p.camYaw = 0
    this.g.toast('내 집이에요. B로 꾸미기, 문 앞에서 F로 나가기')
  }
  /** 집 문 바로 앞 자리 (나갈 때와 저장할 때 써요) */
  homeExit() {
    const v = HOME_DOOR.clone().add(new THREE.Vector3(Math.sin(HOME_YAW) * 1.8, 0, Math.cos(HOME_YAW) * 1.8))
    v.y = heightAt(v.x, v.z)
    return v
  }
  leaveHome() {
    this.inHome = false
    this.editing = false
    if (this.ghost) { this.homeGroup.remove(this.ghost); this.ghost = null }
    const p = this.g.player
    p.pos.copy(this.homeExit())
  }
  // 집 안 벽 안쪽에만 있게
  clampHome(pos: THREE.Vector3) {
    pos.x = Math.max(HOME.x - HOME.w / 2 + 0.6, Math.min(HOME.x + HOME.w / 2 - 0.6, pos.x))
    pos.z = Math.max(HOME.z - HOME.d / 2 + 0.6, Math.min(HOME.z + HOME.d / 2 - 0.6, pos.z))
    pos.y = 0
  }

  // 꾸미기: 가진 가구를 골라 캐릭터 앞에 놓기
  toggleEdit() {
    if (!this.inHome) return
    const owned = FURNITURE.filter((f) => itemCount(this.g.save, 'fur_' + f.id) > 0)
    if (!this.editing && !owned.length && !(this.g.save.house?.length)) { this.g.toast('가진 가구가 없어요. 메뉴 → 탈것·집 → 가구 상점에서 사요'); return }
    this.editing = !this.editing
    if (!this.editing && this.ghost) { this.homeGroup.remove(this.ghost); this.ghost = null }
    if (this.editing) this.g.toast('꾸미기: 1·2로 가구 고르기, F로 놓기, X로 가까운 가구 치우기, B로 끝내기')
  }
  private editUpdate() {
    const s = this.g.save, p = this.g.player
    const owned = FURNITURE.filter((f) => itemCount(s, 'fur_' + f.id) > 0)
    const f = owned.length ? owned[((this.pick % owned.length) + owned.length) % owned.length] : null
    const want = f?.id ?? ''
    if (!this.ghost || this.ghost.userData.id !== want) {
      if (this.ghost) this.homeGroup.remove(this.ghost)
      this.ghost = f ? this.furnitureMesh(f.id) : null
      if (this.ghost) { this.ghost.userData.id = want; this.homeGroup.add(this.ghost) }
    }
    const fx = p.pos.x - HOME.x + Math.sin(p.yaw) * 2, fz = p.pos.z - HOME.z + Math.cos(p.yaw) * 2
    this.ghost?.position.set(fx, 0, fz)
    if (this.ghost) this.ghost.rotation.y = p.yaw
    this.g.hud.setPrompt(f ? `놓을 가구: ${f.name} (${itemCount(s, 'fur_' + f.id)}개) · F 놓기 · 1·2 바꾸기 · X 치우기` : '가진 가구가 없어요 · X 치우기 · B 끝내기')
  }
  editKey(code: string) {
    if (!this.editing) return false
    const s = this.g.save, p = this.g.player
    if (code === 'Digit1') this.pick--
    else if (code === 'Digit2') this.pick++
    else if (code === 'KeyF' && this.ghost) {
      const id = this.ghost.userData.id as string
      removeItem(s, 'fur_' + id)
      s.house!.push([id, +this.ghost.position.x.toFixed(2), +this.ghost.position.z.toFixed(2), +p.yaw.toFixed(2)])
      this.refreshFurniture()
    } else if (code === 'KeyX') {
      const lx = p.pos.x - HOME.x, lz = p.pos.z - HOME.z
      let bi = -1, bd = 3
      s.house!.forEach(([, x, z], i) => { const d = Math.hypot(x - lx, z - lz); if (d < bd) { bd = d; bi = i } })
      if (bi >= 0) { addItem(s, 'fur_' + s.house![bi][0]); s.house!.splice(bi, 1); this.refreshFurniture() }
    } else return false
    return true
  }

  // ───── 사진 모드 ─────
  openPhoto() {
    if (this.photo) return
    const g = this.g
    const el = document.createElement('div')
    el.className = 'photo-ui'
    el.innerHTML = `<div class="ph-bar panel">
      <b>사진 모드</b>
      <label>필터 <select data-k="f"><option value="">없음</option><option value="sepia(.6) contrast(1.1)">옛 사진</option><option value="grayscale(1) contrast(1.2)">흑백</option><option value="saturate(1.5) contrast(1.05)">선명하게</option><option value="hue-rotate(200deg) saturate(.8)">몽환</option><option value="brightness(1.15) saturate(.7) sepia(.2)">수묵</option></select></label>
      <label>포즈 <select data-k="p"><option value="idle">서 있기</option><option value="cheer">환호</option><option value="yes">끄덕</option><option value="look">둘러보기</option><option value="fold">팔짱</option><option value="sit">앉기</option><option value="combat">전투 자세</option></select></label>
      <label>거리 <input type="range" min="1.5" max="14" step="0.1" value="4" data-k="d"></label>
      <label>높이 <input type="range" min="-0.5" max="3" step="0.05" value="1.1" data-k="h"></label>
      <button class="btn sm" data-k="shot">찍기 (저장)</button><button class="btn sm" data-k="x">닫기</button>
      <small class="note">화면을 끌어 카메라를 돌려요</small></div>`
    document.body.appendChild(el)
    document.body.classList.add('photo-on')
    if (document.pointerLockElement) document.exitPointerLock()
    this.photo = { el, yaw: g.player.camYaw, pitch: 0.15, dist: 4, h: 1.1, filter: '' }
    const ph = this.photo
    const canvas = g.renderer.renderer.domElement
    el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement
      if (t.dataset.k === 'd') ph.dist = +t.value
      if (t.dataset.k === 'h') ph.h = +t.value
      if (t.dataset.k === 'f') { ph.filter = t.value; canvas.style.filter = t.value }
      if (t.dataset.k === 'p') g.player.avatar.play(t.value as 'idle', true)
    })
    let drag: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => { if (e.target === canvas) drag = { x: e.clientX, y: e.clientY } }
    const move = (e: PointerEvent) => { if (!drag) return; ph.yaw -= (e.clientX - drag.x) * 0.006; ph.pitch = Math.max(-0.6, Math.min(1.2, ph.pitch + (e.clientY - drag.y) * 0.004)); drag = { x: e.clientX, y: e.clientY } }
    const up = () => { drag = null }
    addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up)
    const close = () => {
      removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      canvas.style.filter = ''
      el.remove(); document.body.classList.remove('photo-on'); this.photo = null
    }
    el.querySelector('[data-k="x"]')!.addEventListener('click', close)
    el.querySelector('[data-k="shot"]')!.addEventListener('click', () => {
      g.renderer.render()
      const c = document.createElement('canvas')
      c.width = canvas.width; c.height = canvas.height
      const x = c.getContext('2d')!
      x.filter = ph.filter || 'none'
      x.drawImage(canvas, 0, 0)
      x.filter = 'none'
      x.font = `${Math.round(c.height / 30)}px 'Song Myung', serif`; x.fillStyle = 'rgba(255,255,255,.8)'; x.textAlign = 'right'
      x.fillText('異界緣', c.width - 20, c.height - 20)
      const a = document.createElement('a')
      a.download = `이계연-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`
      a.href = c.toDataURL('image/png')
      a.click()
      g.toast('사진을 저장했어요')
    })
  }
  private photoCamera() {
    const ph = this.photo!, p = this.g.player, cam = this.g.camera
    const tgt = new THREE.Vector3(p.pos.x, p.pos.y + ph.h, p.pos.z)
    cam.position.set(tgt.x + Math.sin(ph.yaw) * Math.cos(ph.pitch) * ph.dist, tgt.y + Math.sin(ph.pitch) * ph.dist, tgt.z + Math.cos(ph.yaw) * Math.cos(ph.pitch) * ph.dist)
    cam.lookAt(tgt)
  }

  // ───── 업적 ─────
  checkAchievements() {
    const s = this.g.save
    for (const a of ACHIEVEMENTS) {
      if (s.ach!.includes(a.id) || !a.check(s)) continue
      s.ach!.push(a.id)
      this.g.hud.banner('업적 달성', `${a.name}${a.title ? ` · 칭호 「${a.title}」` : ''}`)
      // 업적은 화면 위 배너로만 알려요 (채팅창에는 쓰지 않아요)
    }
  }

  update(dt: number) {
    if (this.stableMixers.length && Math.hypot(this.g.player.pos.x + 85, this.g.player.pos.z - 13) < 70) for (const m of this.stableMixers) m.update(dt)
    this.updateDeer(dt)
    const g = this.g
    const t = g.time
    for (const n of this.nodes) {
      if (!n.mesh.visible && n.ready <= t) n.mesh.visible = true
      const sp = n.mesh.getObjectByName('spark')
      if (sp) { sp.position.y = 1.1 + Math.sin(t * 3 + n.pos.x) * 0.15; sp.visible = n.ready <= t }
    }
    if (this.mount) {
      const p = g.player
      if (p.inCombatT > 0.5 || p.dead) { this.dismount(); g.toast('공격을 받아 탈것에서 내렸어요') }
      else {
        this.mount.root.position.copy(p.pos)
        this.mount.root.rotation.y = p.yaw
        const sp = p.moveSpeed
        this.animMount(sp > 8 ? 'run' : sp > 0.5 ? 'walk' : 'idle', dt)
      }
    }
    if (this.inHome) this.clampHome(g.player.pos)
    if (this.editing) this.editUpdate()
    if (this.photo) this.photoCamera()
    this.achT += dt
    if (this.achT > 2) { this.achT = 0; this.checkAchievements() }
  }
}

