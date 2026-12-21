import './content'
import './styles.css'
import * as THREE from 'three'
import { Renderer } from './engine/renderer'
import { World, CITY_SPAWN } from './world/world'
import { Avatar } from './char/avatar'
import { preload, clips, CORE_ASSETS } from './engine/assets'
import { setCaptureRenderer } from './world/kit'
import { JOBS, type JobId } from './data'
import { loadSave, writeSave, loadSettings, writeSettings, storeVrm, loadVrm, type SaveData, type Look } from './save'
import { titleScreen, inkTransition, createScreen, gachaScreen, settingsOnly, type WeaponPick } from './ui/screens'
import { Game } from './game/game'
import { applyQuality } from './engine/perf'

const app = document.getElementById('app')!
const loading = document.createElement('div')
loading.className = 'loading'
loading.innerHTML = '<div class="ld-logo">이계연</div><div class="ld-bar"><i></i></div><div class="ld-text">세계를 불러오는 중</div>'
document.body.appendChild(loading)
const ldBar = loading.querySelector('i') as HTMLElement

const settings = loadSettings()
await preload(CORE_ASSETS, (d, n) => { ldBar.style.transform = `scaleX(${d / n})` })
await clips()
const gq = applyQuality(settings.quality)
const renderer = new Renderer(app, gq)
if (location.search.includes('debug')) (globalThis as unknown as { __r: Renderer }).__r = renderer
setCaptureRenderer(renderer.renderer)
const world = new World(gq)
renderer.scene.add(world.group)

let mode: 'title' | 'create' | 'game' = 'title'
let game: Game | null = null
let preview: Avatar | null = null

// 타이틀 화면은 2D 수묵 산수화가 배경이라 3D는 그리지 않아요 (카메라만 도시에 둬요)
function titleCamera(_dt: number) {
  const cam = renderer.camera
  cam.position.set(60, 30, 60)
  cam.lookAt(0, 4, 0)
}

let previewYaw = 0.3
const PREVIEW_POS = new THREE.Vector3(8, 0, 8)
// 얼굴을 꾸밀 때는 카메라가 얼굴 가까이 다가가요 (0 = 몸 전체, 1 = 얼굴)
let zoomGoal = 0, zoom = 0
document.addEventListener('create-zoom', (e) => { zoomGoal = (e as CustomEvent<number>).detail })
function createCamera(dt = 0.016) {
  const cam = renderer.camera
  const h = preview?.height ?? 1.8
  const narrow = innerHeight < 520
  zoom += (zoomGoal - zoom) * Math.min(1, dt * 6)
  const dist = THREE.MathUtils.lerp(narrow ? 3.4 : 4.2, narrow ? 0.7 : 0.78, zoom)
  const head = preview ? preview.headWorld(new THREE.Vector3()) : new THREE.Vector3(PREVIEW_POS.x, h * 0.9, PREVIEW_POS.z)
  const fy = head.y + 0.09
  const ty = THREE.MathUtils.lerp(h * (narrow ? 0.52 : 0.55), fy, zoom)
  const tx = THREE.MathUtils.lerp(PREVIEW_POS.x, head.x, zoom)
  cam.position.set(tx + 0.5 * (1 - zoom) + 0.05 * zoom, THREE.MathUtils.lerp(h * 0.62, fy + 0.02, zoom), PREVIEW_POS.z + dist)
  cam.lookAt(tx, ty, PREVIEW_POS.z)
  if (preview && zoomGoal > 0.5 && preview.anim !== 'idle') preview.play('idle')
  // 왼쪽 패널에 가리지 않게, 남은 오른쪽 공간 한가운데에 캐릭터가 오도록 화면을 밀어요
  const side = document.querySelector('.create .side')
  const right = side ? side.getBoundingClientRect().right : 0
  const shift = Math.round(right / 2)
  const turn = document.querySelector<HTMLElement>('.create .turn')
  if (turn) turn.style.left = `${Math.round(right + (innerWidth - right) / 2)}px`
  if (cam.view?.offsetX !== -shift || cam.view?.fullWidth !== innerWidth || cam.view?.fullHeight !== innerHeight) {
    cam.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight)
  }
  renderer.followSun(PREVIEW_POS)
  world.cull(cam.position)
}

function setPreview(job: JobId, look: Look, vrm: ArrayBuffer | null, wp: WeaponPick & { touched?: boolean } = { show: 0, looks: [0, 0] }) {
  preview?.dispose()
  preview = new Avatar(look, 'human')
  preview.setWeapon(JOBS[job].weapons[wp.show], wp.looks[wp.show])
  preview.root.position.copy(PREVIEW_POS)
  preview.root.rotation.y = previewYaw
  renderer.scene.add(preview.root)
  preview.play(wp.touched ? 'combat' : 'idle', true)
  if (vrm) {
    const p = preview
    p.loadVrm(vrm).catch((e: Error) => alert(e?.message?.startsWith('VRM') || e?.message?.includes('최대') ? e.message : 'VRM 파일을 읽지 못했어요. 다른 파일을 골라 주세요.'))
  }
}

function showTitle() {
  mode = 'title'
  const save = loadSave()
  const el = titleScreen(!!save, {
    start: () => inkTransition(() => { el.remove(); startCreate() }),
    cont: () => { el.remove(); void startGame(save!) },
    settings: () => {
      const before = JSON.stringify([settings.quality, settings.online])
      settingsOnly(settings, () => {
        writeSettings(settings)
        if (before !== JSON.stringify([settings.quality, settings.online])) location.reload()
      })
    }
  })
}

function startCreate() {
  mode = 'create'
  let chosen: { job: JobId; look: Look; vrm: ArrayBuffer | null; wp: string } = { job: 'swordsman', look: { model: -1, hair: '', skin: '', outfit: '', height: 1 }, vrm: null, wp: '' }
  createScreen(
    (job, look, vrm, wp) => {
      const changed = job !== chosen.job || vrm !== chosen.vrm || JSON.stringify(look) !== JSON.stringify(chosen.look) || JSON.stringify(wp) !== chosen.wp || !preview
      chosen = { job, look: { ...look }, vrm, wp: JSON.stringify(wp) }
      if (changed) setPreview(job, look, vrm, { ...wp, touched: job === chosen.job })
    },
    (r) => {
      gachaScreen(3, async (race, left) => {
        preview?.dispose()
        preview = null
        const save: SaveData = {
          version: 1,
          name: r.name,
          job: r.job,
          race: race.id,
          rerolls: left,
          look: r.look,
          level: 1,
          xp: 0,
          quest: 0,
          questCount: 0,
          potions: 3,
          weapon: 0,
          inv: { [`${r.job}.0.0`]: 1 },
          equip: [`${r.job}.0.0`, ''],
          gold: 30,
          pos: [CITY_SPAWN.x, 0, CITY_SPAWN.z],
          settings,
          hasVrm: !!r.vrm
        }
        await storeVrm(r.vrm).catch(() => {})
        writeSave(save)
        intro(() => void startGame(save))
      })
    },
    () => { preview?.dispose(); preview = null; showTitle() },
    (d) => { previewYaw += d * 0.7 }
  )
}

function intro(next: () => void) {
  inkTransition(next, { msg: '덜컹이던 마차가 멈춰 섰다.<br><br>대륙 한가운데, 서쪽 왕국과 동쪽 제국 사이의 교역 도시.<br>새로운 모험가의 첫날이 시작된다.', hold: 3600 })
}

async function startGame(save: SaveData) {
  save.settings = settings
  const vrm = save.hasVrm ? await loadVrm().catch(() => null) : null
  game = new Game(renderer, world, save, vrm, () => {
    game?.destroy()
    location.reload()
  })
  mode = 'game'
  if (location.search.includes('debug')) {
    (globalThis as unknown as { __game: Game }).__game = game
    void import('./world/caves').then(({ caveAt, caveDoor, CAVES }) => {
      const G = globalThis as unknown as Record<string, unknown>
      G.__chestOf = (x: number) => { const c = caveAt(x)!; return [c.chest.x + 1.2, 0, c.chest.z + 1.2] }
      G.__door = (i: number) => caveDoor(CAVES[i])
      G.__exitOf = (x: number) => { const c = caveAt(x)!; return [c.exit.x, 0, c.exit.z] }
    })
  }
}

let last = performance.now()
// 한동안 너무 느리면 감자 모드를 권해요 (한 번만)
let slowT = 0, slowN = 0, slowAsked = false
function frame(now: number) {
  const raw = (now - last) / 1000
  const dt = Math.min(0.05, raw)
  last = now
  if (mode === 'game' && game && !slowAsked && settings.quality !== 'potato') {
    slowT += raw; slowN++
    if (slowT > 12) {
      if (slowN / slowT < 20) { slowAsked = true; game.hud.toast('화면이 많이 끊겨요. 설정 → 그래픽 품질에서 「감자」를 골라 보세요') }
      slowT = 0; slowN = 0
    }
  }
  if (mode !== 'create' && renderer.camera.view?.enabled) renderer.camera.clearViewOffset()
  if (mode === 'game' && game) game.update(dt)
  else if (mode === 'create') { if (preview) { preview.root.rotation.y += (previewYaw - preview.root.rotation.y) * Math.min(1, dt * 8); preview.update(dt) } createCamera(dt) }
  else titleCamera(dt)
  if (mode !== 'title') renderer.render()
  requestAnimationFrame(frame)
}

// 첫 화면을 그린 뒤 로딩 표시를 지워요
renderer.render()
loading.classList.add('done')
setTimeout(() => loading.remove(), 700)
showTitle()
requestAnimationFrame(frame)
addEventListener('beforeunload', () => game?.persist())
