import * as THREE from 'three'
import { QUESTS, DIALOG, XP_TABLE, RACES, type QuestDef } from '../data'
import { writeSave, writeSettings, deleteSave, type SaveData, type Look } from '../save'
import type { Renderer } from '../engine/renderer'
import { Input } from '../engine/input'
import { World, DUNGEON, CITY_SPAWN, DUNGEON_EXIT } from '../world/world'
import { PLACES, CITY_R } from '../world/terrain'
import { Avatar, type Anim } from '../char/avatar'
import { Effects } from './fx'
import { EnemyManager, type Enemy, type EnemyHost } from './enemy'
import { Player, type PlayerHost } from './player'
import { Net } from '../net/net'
import { ITEMS, addItem, weaponsFor } from '../items'
import { RARITY_COLOR, type Rarity } from '../data'
import { Hud } from '../ui/hud'
import { TouchControls } from '../ui/touch'
import { dialogBox, menuScreen, esc } from '../ui/screens'

interface Npc { id: string; name: string; avatar: Avatar; pos: THREE.Vector3; label: HTMLDivElement; yaw: number }

const QI = (id: string) => QUESTS.findIndex((q) => q.id === id)
const DEN_OUTSIDE = new THREE.Vector3(PLACES.den.x + 9, 0, PLACES.den.y + 10)

export class Game implements EnemyHost, PlayerHost {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  fx: Effects
  input: Input
  enemies: EnemyManager
  player: Player
  hud: Hud
  net: Net | null = null
  touch: TouchControls | null = null
  npcs: Npc[] = []
  xpTable = XP_TABLE
  private npcLayer: HTMLDivElement
  private dialogOpen = false
  private menuOpen = false
  private stopT = 0
  private saveT = 0
  private t = 0
  private zone = ''
  private ended = false

  constructor(public renderer: Renderer, public world: World, public save: SaveData, vrm: ArrayBuffer | null, private exit: () => void) {
    this.scene = renderer.scene
    this.camera = renderer.camera
    this.fx = new Effects(this.scene, this.camera)
    this.input = new Input(renderer.renderer.domElement)
    this.enemies = new EnemyManager(this)
    this.player = new Player(save, this)
    this.player.pos.y = world.groundAt(this.player.pos.x, this.player.pos.z)
    this.npcLayer = document.createElement('div')
    this.npcLayer.className = 'name-layer'
    document.body.appendChild(this.npcLayer)
    this.hud = new Hud(this)
    this.applySettings(false)

    if (matchMedia('(pointer: coarse)').matches) {
      document.body.classList.add('is-touch')
      this.touch = new TouchControls(this.input, this.player.job, () => this.openMenu(), () => this.hud.focusChat())
    }
    this.buildNpcs()
    this.setupSpawns()
    if (vrm) this.player.avatar.loadVrm(vrm).catch(() => this.toast('VRM 모델을 불러오지 못했어요. 기본 모델로 할게요'))

    if (save.settings.online) {
      this.net = new Net(this.scene, this.camera, {
        chat: (from, text, party) => this.hud.log(`${party ? '[파티] ' : ''}${from}: ${text}`, party ? 'pt' : ''),
        system: (text) => this.hud.log(text, 'sys'),
        invite: (peerId, name) => this.hud.showInvite(name, () => this.net?.accept(peerId)),
        partyChanged: () => this.hud.renderParty(),
        peersChanged: () => {}
      })
      this.net.myName = save.name
      this.net.myVrm = vrm
      this.net.connect()
      if (save.settings.voice) this.applySettings(false)
      this.hud.log('온라인에 연결했어요. 같은 세계에 있는 사람이 근처에 보여요.', 'sys')
    } else this.hud.log('오프라인으로 플레이해요. 설정에서 온라인을 켤 수 있어요.', 'sys')

    this.hud.hint('move', this.touch
      ? '왼쪽 조이스틱으로 이동하고, 화면 오른쪽을 끌어 카메라를 돌려요. 길 안내는 위쪽 나침반의 ◆ 표시예요'
      : '이동은 WASD, 화면을 클릭하면 마우스로 카메라를 돌려요. 길 안내는 위쪽 나침반의 ◆ 표시를 따라가요')
    if (this.world.inDungeon(this.player.pos.x)) this.enterDungeon(false)
  }

  // ───── NPC ─────
  private buildNpcs() {
    const mk = (id: string, name: string, look: Look, x: number, z: number, yaw: number, weapon?: Parameters<Avatar['setWeapon']>[0], anim: Anim = 'idle') => {
      const avatar = new Avatar(look, 'human')
      if (weapon) avatar.setWeapon(weapon)
      avatar.play(anim, true)
      const pos = new THREE.Vector3(x, this.world.groundAt(x, z), z)
      avatar.root.position.copy(pos)
      avatar.root.rotation.y = yaw
      this.scene.add(avatar.root)
      const label = document.createElement('div')
      label.className = 'name-tag npc-tag'
      label.textContent = name
      this.npcLayer.appendChild(label)
      this.npcs.push({ id, name, avatar, pos, label, yaw })
    }
    mk('orban', '오르반', { model: 0, body: 'm', style: 'peasant', hairStyle: 4, beard: true, hair: '#9a9590', skin: '#f2d2bc', outfit: '#b8a890', height: 1.02 }, 4, 6, 0.9, undefined, 'fold')
    mk('leona', '레오나', { model: 1, body: 'f', style: 'peasant', hairStyle: 1, hair: '#d9b46a', skin: '#ffe9dc', outfit: '#c8d8ff', height: 1 }, -30, 9, -1.4, { name: '기사검', kind: 'shield', range: 2, speed: 1, power: 1 }, 'look')
    mk('merchant', '상인', { model: 2, body: 'm', style: 'peasant', hairStyle: 2, hair: '#5a3424', skin: '#f2d2bc', outfit: '#ffe7b0', height: 0.97 }, 9.5, -10, 2.4, undefined, 'counter')
  }

  private setupSpawns() {
    const wolves = [[-90, 4], [-98, 16], [-84, 22], [-105, -2], [-112, 18], [-95, 30], [-128, -28], [-120, -42], [-75, 30]]
    for (const [x, z] of wolves) this.enemies.addSpawn('wolf', x, z, true, 1)
    if (this.save.quest > QI('portal')) this.openPortalArea(false)
  }

  private openPortalArea(fresh: boolean) {
    this.world.openPortal()
    const { x, y } = PLACES.portal
    const pts = [[x + 6, y + 8], [x - 7, y + 6], [x + 2, y - 9]]
    for (const [px, pz] of pts) this.enemies.addSpawn('mutant', px, pz, true, 2)
    if (fresh) this.shake(0.6)
  }

  // ───── EnemyHost / PlayerHost ─────
  get playerPos() { return this.player.pos }
  playerAlive() { return !this.player.dead }
  hurtPlayer(dmg: number, from: THREE.Vector3) { this.player.hurt(dmg, from) }
  shake(a: number) { if (this.save.settings.hitFx === 'full') this.player.addShake(a) }
  hitStop(t: number) { if (this.save.settings.hitFx === 'full') this.stopT = Math.max(this.stopT, t) }
  toast(msg: string) { this.hud.toast(msg) }
  hint(id: string, msg: string) { this.hud.hint(id, msg) }
  canControl() { return !this.dialogOpen && !this.menuOpen }

  onDeath() {
    this.hud.setDead(true)
  }

  onRespawn() {
    this.hud.setDead(false)
    const p = CITY_SPAWN.clone()
    p.y = this.world.groundAt(p.x, p.z)
    this.player.respawn(p)
    this.setZoneLook()
  }

  // 얻은 물건 알림
  give(id: string, n = 1, from = '') {
    const it = ITEMS[id]
    if (!it) return
    addItem(this.save, id, n)
    this.hud.loot(`${from ? from + ' ' : ''}${it.name}${n > 1 ? ' ×' + n : ''}`, RARITY_COLOR[it.rarity])
  }
  giveGold(n: number) {
    this.save.gold += n
    this.hud.loot(`${n} 금화`, '#ffd76a')
  }
  // 내 직업 무기 중 하나 (등급 지정)
  giveWeapon(rarity: Rarity, slot?: 0 | 1, from = '') {
    const s = slot ?? (Math.random() < 0.5 ? 0 : 1)
    const list = weaponsFor(this.save.job, s, rarity)
    if (!list.length) return
    const pick = list[Math.floor(Math.random() * list.length)]
    this.give(pick.id, 1, from)
    this.hint('inv', '새 무기를 얻었어요! 메뉴(Tab)의 인벤토리에서 바꿔 낄 수 있어요')
  }

  private drop(e: Enemy) {
    const r = Math.random
    const k = e.def.kind
    if (k === 'wolf') {
      this.giveGold(3 + Math.floor(r() * 4))
      if (r() < 0.5) this.give('wolf_fang')
      if (r() < 0.05) this.giveWeapon('고급')
    } else if (k === 'mutant') {
      this.giveGold(8 + Math.floor(r() * 7))
      if (r() < 0.6) this.give('mutant_shard')
      if (r() < 0.08) this.giveWeapon('고급'); else if (r() < 0.04) this.giveWeapon('희귀')
    } else {
      this.giveGold(150)
      this.give('iron_plate', 2)
      this.giveWeapon('영웅')
      this.giveWeapon('희귀')
    }
  }

  onKill(e: Enemy) {
    this.player.gainXp(e.def.xp)
    this.drop(e)
    this.fx.number(e.pos.clone().setY(e.pos.y + 2.5 * e.def.scale), `+${e.def.xp} 경험치`, 'info')
    const q = this.quest
    if (q?.kind === 'kill' && q.target === e.def.kind) {
      this.save.questCount++
      if (this.save.questCount >= (q.count ?? 1)) {
        if (q.id === 'wolves') this.talk(DIALOG.wolves_done, () => this.advance())
        else if (q.id === 'boss') {
          this.toast('철갑 짐승을 쓰러뜨렸어요!')
          this.world.setExit(true)
          this.advance()
          this.hint('exit', '굴 안쪽의 빛나는 문으로 밖에 나갈 수 있어요')
        } else this.advance()
      }
    }
  }

  // ───── 퀘스트 ─────
  get quest(): QuestDef | undefined { return QUESTS[this.save.quest] }

  private advance() {
    this.save.quest++
    this.save.questCount = 0
    const q = this.quest
    if (q) this.toast(`새 목표: ${q.goal}`)
    this.persist()
  }

  questMarker(): THREE.Vector2 | null {
    const q = this.quest
    if (!q) return null
    if (q.id === 'boss') return this.world.inDungeon(this.player.pos.x) ? null : PLACES.den.clone()
    if (q.marker) {
      if (this.world.inDungeon(this.player.pos.x)) return null
      return new THREE.Vector2(q.marker[0], q.marker[1])
    }
    return null
  }

  private talk(lines: string[], done?: () => void) {
    this.dialogOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    dialogBox(lines, () => {
      this.dialogOpen = false
      done?.()
    })
  }

  private talkTo(npc: Npc) {
    npc.avatar.root.rotation.y = Math.atan2(this.player.pos.x - npc.pos.x, this.player.pos.z - npc.pos.z)
    const q = this.quest
    if (npc.id === 'orban') {
      if (q?.id === 'arrive') return this.talk(DIALOG.arrive, () => { this.advance(); this.hint('compass', '목표 방향은 나침반과 미니맵의 ◆ 표시예요. 자동 이동은 없으니 직접 찾아가 보세요') })
      if (q?.id === 'report') return this.talk(DIALOG.report, () => this.advance())
      if (q?.id === 'end') return this.talk(DIALOG.end, () => { this.advance(); this.ended = true; this.toast('1장 「첫 번째 문」 완료!') })
      return this.talk(DIALOG.orban_idle)
    }
    if (npc.id === 'leona') return this.talk(DIALOG.leona)
    if (npc.id === 'merchant') return this.talk(DIALOG.merchant, () => { this.save.potions = Math.min(9, this.save.potions + 3) })
  }

  // ───── 던전 ─────
  private enterDungeon(fromOutside: boolean) {
    const p = this.player
    if (fromOutside) {
      p.pos.set(DUNGEON.x, 0, DUNGEON.z + DUNGEON.r - 14)
      p.camYaw = 0
      p.yaw = Math.PI
    }
    const qi = this.save.quest
    if (qi === QI('den')) this.advance()
    if (this.save.quest === QI('boss') && !this.enemies.boss()) {
      this.enemies.removeSpawnsOf('boss')
      this.enemies.addSpawn('boss', DUNGEON.x, DUNGEON.z - 6, false, 1)
      this.hint('boss', '붉게 표시되는 범위는 곧 공격이 들어오는 곳이에요. 회피로 피하세요!')
    }
    this.world.setExit(this.save.quest > QI('boss'))
    this.setZoneLook()
  }

  private leaveDungeon() {
    this.player.pos.copy(DEN_OUTSIDE)
    this.player.pos.y = this.world.groundAt(DEN_OUTSIDE.x, DEN_OUTSIDE.z)
    this.player.camYaw = Math.atan2(DEN_OUTSIDE.x - PLACES.den.x, DEN_OUTSIDE.z - PLACES.den.y)
    this.enemies.removeSpawnsOf('boss')
    this.setZoneLook()
  }

  private fade(fn: () => void) {
    const f = document.createElement('div')
    f.className = 'fade'
    document.body.appendChild(f)
    requestAnimationFrame(() => f.classList.add('on'))
    setTimeout(() => {
      fn()
      f.classList.remove('on')
      setTimeout(() => f.remove(), 900)
    }, 700)
  }

  zoneInfo(): { name: string; sub: string } {
    const p = this.player.pos
    if (this.world.inDungeon(p.x)) return { name: '철갑 짐승의 굴', sub: '변이의 숨결이 고인 곳' }
    if (Math.hypot(p.x, p.z) < CITY_R + 4) return { name: '교역 도시', sub: '두 나라의 길이 만나는 곳' }
    if (Math.hypot(p.x - PLACES.portal.x, p.z - PLACES.portal.y) < 26) return { name: '고대 유적', sub: '첫 번째 문이 열린 자리' }
    if (Math.hypot(p.x - PLACES.den.x, p.z - PLACES.den.y) < 26) return { name: '바위 굴 입구', sub: '짐승의 발자국이 끊긴 곳' }
    if (Math.hypot(p.x + 100, p.z - 12) < 32 || Math.hypot(p.x + 124, p.z + 35) < 18) return { name: '늑대 언덕', sub: '서쪽 들판' }
    return { name: '서쪽 들판', sub: '바람이 머무는 초원' }
  }
  zoneName() { return this.zoneInfo().name }

  private setZoneLook() {
    const z = this.world.inDungeon(this.player.pos.x) ? 'dungeon' : 'field'
    if (z === this.zone) return
    this.zone = z
    const r = this.renderer
    const fog = r.scene.fog as THREE.Fog
    if (z === 'dungeon') {
      r.setSkyColors(0x0b0912, 0x1a1424, 0x0b0912, 0x1a1424)
      fog.near = 10; fog.far = 90
      r.hemi.intensity = 1.6
      r.hemi.color.set(0xc8b0ff); r.hemi.groundColor.set(0x3a2a40)
      r.sun.intensity = 1.6
      document.documentElement.style.setProperty('--accent', '#c79bff')
      document.documentElement.style.setProperty('--line', 'rgba(199,155,255,.45)')
    } else {
      r.setSkyColors(0x4b86d6, 0xa9d0f2, 0xf3e3c8, 0xbfd8ee)
      fog.near = 80; fog.far = 380
      r.hemi.intensity = 1.4
      r.hemi.color.set(0xcfe6ff); r.hemi.groundColor.set(0x5b6b45)
      r.sun.intensity = 2.6
      document.documentElement.style.setProperty('--accent', '#e8c77a')
      document.documentElement.style.setProperty('--line', 'rgba(232,199,122,.45)')
    }
  }

  // ───── 상호작용 ─────
  private interactTarget(): { text: string; run: () => void } | null {
    const p = this.player.pos
    for (const n of this.npcs) if (n.pos.distanceTo(p) < 3.6) return { text: `${n.name}과(와) 대화`, run: () => this.talkTo(n) }
    if (!this.world.inDungeon(p.x)) {
      if (Math.hypot(p.x - PLACES.den.x, p.z - PLACES.den.y) < 8) {
        if (this.save.quest >= QI('den')) return { text: '굴로 들어가기', run: () => this.fade(() => this.enterDungeon(true)) }
        return { text: '어두운 굴 (아직은 들어갈 이유가 없어요)', run: () => {} }
      }
    } else if (this.world.exitActive) {
      if (Math.hypot(p.x - DUNGEON_EXIT.x, p.z - DUNGEON_EXIT.z) < 4.5) return { text: '굴 밖으로 나가기', run: () => this.fade(() => this.leaveDungeon()) }
    }
    return null
  }

  private checkReach() {
    const q = this.quest
    if (!q || q.kind !== 'reach' || !q.marker || this.dialogOpen) return
    const p = this.player.pos
    if (Math.hypot(p.x - q.marker[0], p.z - q.marker[1]) > 10) return
    if (q.id === 'portal') {
      this.openPortalArea(true)
      this.talk(DIALOG.portal, () => this.advance())
    }
    // 'den' 은 굴에 들어가면 진행돼요
  }

  // ───── 채팅, 파티 ─────
  sendChat(text: string, party: boolean) {
    if (party && !this.net?.party.size) { this.hud.log('파티원이 없어요', 'sys'); return }
    this.hud.log(`${party ? '[파티] ' : ''}${this.save.name}: ${text}`, party ? 'pt' : '')
    this.net?.chat(text, party)
  }

  partyAction() {
    if (!this.net) { this.toast('온라인이 꺼져 있어요'); return }
    const near = this.net.nearestPeer(this.player.pos, 8)
    if (near?.state && !this.net.party.has(near.peerId)) {
      this.net.invite(near.peerId)
      this.hud.log(`${near.state.n} 님을 파티에 초대했어요`, 'sys')
    } else if (this.net.party.size) {
      this.net.leaveParty()
      this.hud.log('파티를 떠났어요', 'sys')
    } else this.toast('가까이(8m) 있는 플레이어가 없어요')
  }

  // ───── 메뉴, 설정, 저장 ─────
  openMenu() {
    if (this.menuOpen || this.dialogOpen) return
    this.menuOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    const p = this.player
    const race = RACES.find((r) => r.id === this.save.race)!
    menuScreen({
      settings: this.save.settings,
      statsHtml: () => `<table>
        <tr><td>이름</td><td>${esc(this.save.name)}</td></tr>
        <tr><td>직업</td><td>${p.job.name} (${p.job.line} · ${p.job.role})</td></tr>
        <tr><td>종족</td><td>${race.name} <small style="opacity:.7">[${race.rarity}]</small><br><small class="note">${race.ability}</small></td></tr>
        <tr><td>레벨</td><td>${this.save.level} (경험치 ${this.save.xp})</td></tr>
        <tr><td>체력</td><td>${Math.ceil(p.hp)} / ${p.maxHp}</td></tr>
        <tr><td>${p.job.resource}</td><td>${Math.floor(p.mp)} / ${p.maxMp}</td></tr>
        <tr><td>공격력 · 방어력</td><td>${Math.round(p.atk)} · ${Math.round(p.def)}</td></tr>
        <tr><td>이동 속도</td><td>${p.spd.toFixed(1)}</td></tr>
        <tr><td>무기</td><td>${p.job.weapons.map((w, i) => (i === this.save.weapon ? `<b>${w.name}</b>` : w.name)).join(' / ')}</td></tr>
        <tr><td>스킬</td><td>${p.job.skills.map((s) => `${s.name} <small class="note">— ${s.desc}</small>`).join('<br>')}</td></tr>
        <tr><td>궁극기</td><td>${p.job.ultimate.name} <small class="note">— ${p.job.ultimate.desc}</small></td></tr>
        <tr><td>회복약</td><td>${this.save.potions}개</td></tr></table>`,
      applySettings: (reload) => {
        this.applySettings(reload)
      },
      save: () => this.persist(),
      toTitle: () => { this.menuOpen = false; this.exit() },
      wipe: () => { deleteSave(); location.reload() },
      close: () => { this.menuOpen = false }
    })
  }

  private applySettings(reload: boolean) {
    const s = this.save.settings
    this.input.sensitivity = s.sensitivity
    this.fx.calm = s.hitFx === 'calm'
    this.hud.applyHudSettings()
    if (this.net) {
      const vc = this.net.voice
      vc.mode = s.voiceMode
      vc.volume = s.voiceVol
      if (s.voice && !vc.active) void vc.start().then((ok) => { if (!ok) { s.voice = false; writeSettings(s) } })
      if (!s.voice && vc.active) { vc.stop(); this.hud.log('음성 채팅을 껐어요', 'sys') }
      this.touch?.setTalk(s.voice && s.voiceMode === 'ptt' ? (on) => vc.setPtt(on) : null)
    }
    writeSettings(s)
    this.persist()
    if (reload) location.reload()
  }

  persist() {
    const p = this.player
    const pos = p.dead ? CITY_SPAWN : p.pos
    this.save.pos = [pos.x, pos.y, pos.z]
    writeSave(this.save)
  }

  // ───── 매 프레임 ─────
  update(rawDt: number) {
    this.t += rawDt
    this.input.update()
    if (this.input.consume('menu')) this.openMenu()
    if (this.input.consume('chat')) this.hud.focusChat()
    if (this.input.consume('party')) this.partyAction()

    // 타격 정지
    let dt = rawDt
    if (this.stopT > 0) { this.stopT -= rawDt; dt = rawDt * 0.15 }

    this.player.update(dt, rawDt)
    this.enemies.update(dt, this.t, this.camera)
    // 적과 겹치지 않게 밀어내기
    const pp = this.player.pos
    for (const e of this.enemies.enemies) {
      if (e.dead) continue
      const dx = pp.x - e.pos.x, dz = pp.z - e.pos.z
      const min = e.radius + 0.5
      const d = Math.hypot(dx, dz)
      if (d < min && d > 1e-4 && Math.abs(pp.y - e.pos.y) < 3) { pp.x = e.pos.x + (dx / d) * min; pp.z = e.pos.z + (dz / d) * min }
    }
    this.world.update(dt, this.t, this.camera.position)
    this.fx.update(dt)
    // 큰 적 몸이 카메라를 가리면 카메라를 플레이어 쪽으로 당겨요
    const boss = this.enemies.boss()
    if (boss) {
      const c = this.camera.position
      const tgt = new THREE.Vector3(pp.x, pp.y + this.player.avatar.height * 0.85, pp.z)
      const r = boss.def.scale * 1.4
      const inside = (v: THREE.Vector3) => Math.hypot(v.x - boss.pos.x, v.z - boss.pos.z) < r && v.y < boss.pos.y + boss.def.scale * 1.6
      if (inside(c)) {
        const from = c.clone()
        for (let k = 0.95; k > 0.1; k -= 0.05) {
          c.lerpVectors(tgt, from, k)
          if (!inside(c)) break
        }
        this.camera.lookAt(tgt)
      }
    }

    // 상호작용
    const target = this.canControl() && !this.player.dead ? this.interactTarget() : null
    this.hud.setPrompt(target?.text ?? null)
    if (this.input.consume('interact') && target) target.run()
    this.checkReach()
    this.setZoneLook()

    // NPC
    const v = new THREE.Vector3()
    for (const n of this.npcs) {
      n.avatar.update(rawDt)
      v.copy(n.pos).setY(n.pos.y + n.avatar.height + 0.35).project(this.camera)
      const near = n.pos.distanceTo(this.player.pos) < 40
      n.label.style.display = v.z < 1 && near ? 'block' : 'none'
      n.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`
    }

    // 온라인
    if (this.net) {
      const p = this.player
      this.net.publish({
        n: this.save.name, j: this.save.job, r: this.save.race, l: this.save.look, w: this.save.weapon, wl: p.item?.look ?? 0,
        p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], y: +p.yaw.toFixed(2), a: p.animName,
        hp: Math.round(p.hp), mhp: p.maxHp, lv: this.save.level, v: this.save.hasVrm
      }, performance.now())
      this.net.update(rawDt, this.player.pos)
      this.hud.setMic(this.net.voice.active, this.net.voice.talking)
    }

    this.hud.update(rawDt)
    this.touch?.setUltReady(this.player.ult >= 100)
    this.renderer.followSun(this.player.pos)

    this.saveT += rawDt
    if (this.saveT > 10) { this.saveT = 0; this.persist() }
    this.input.endFrame()
    void this.ended
  }

  destroy() {
    this.persist()
    this.net?.disconnect()
    this.hud.destroy()
    this.touch?.destroy()
    this.npcLayer.remove()
    document.querySelectorAll('.dmg-layer, .name-layer').forEach((e) => e.remove())
    document.body.classList.remove('is-touch')
  }
}
