import { Guilds } from './guilds'
import * as THREE from 'three'
import { WATER_Y, safeZoneAt } from '../world/terrain'
import type { Bounty } from './guilds'
import { WorldEvents, type FieldEventSave } from './events'
import { Extras, dailyHook } from './extras'
import { Gathering } from './gathering'
import { Depth } from './depth'
import { Festival, FEST_NPC, festivalOn } from './festival'
import { Pets } from './pets'
import { Cards, CARD_NPC } from './cards'
import { Rep } from './rep'
import { Wander } from './wander'
import { dmgHooks } from './enemy'
import { RESEARCH_AT, RESEARCH_BONUS, researchLv, CODEX_ENEMIES, randomSetPiece } from '../content'
import { Affinity } from './affinity'
import { Race, RACE_NPC } from './race'
import { lifeLevel } from '../content'
import { levelAt as levelAtC, townAt as townAtC, nationAt, lakeAt, landN } from '../world/continent'
import { atmos } from '../engine/atmos'
import { QUESTS, DIALOG, XP_TABLE, RACES, type QuestDef } from '../data'
import { writeSave, writeSettings, deleteSave, type SaveData, type Look } from '../save'
import type { Renderer } from '../engine/renderer'
import { Input } from '../engine/input'
import { World, DUNGEON, CITY_SPAWN, DUNGEON_EXIT } from '../world/world'
import { PLACES, CITY_R, WALL_R, KINGDOM_X, EMPIRE_X, RUNE_STONES, seaD, PLACE_NAMES } from '../world/terrain'
import { SPOTS, CRATE_SPOTS } from '../world/city'
import { Avatar, type Anim } from '../char/avatar'
import { Effects } from './fx'
import { EnemyManager, type Enemy, type EnemyHost } from './enemy'
import { Player, type PlayerHost } from './player'
import { Net } from '../net/net'
import { ADV1, ADV2, ADV1_LEVEL, ADV2_LEVEL, ADV_CORE_DESC, adv1Of, adv1Options, adv2Options, type Adv1, type Adv2 } from '../classes'
import { Fog } from './fog'
import { patchHtml, GIFT_CODES, isAdminCode } from '../patch'
import { itemIcon } from '../ui/icons'
import { ITEMS, addItem, removeItem, itemCount, weaponsFor, UNIQUES } from '../items'
import { RARITY_COLOR, type Rarity } from '../data'
import { Hud } from '../ui/hud'
import { TouchControls } from '../ui/touch'
import { dialogBox, inkTransition, menuScreen, radialMenu, esc } from '../ui/screens'
import { RealmSys, REALM_SIDE, SHOPS, townZone } from './realms'
import { SIDE } from './side'
import { bagHtml, statsHtml, treeHtml, questHtml, shopHtml, panelAct, type PanelCtx } from '../ui/panels'
import { gearHtml, achHtml, codexHtml, journalHtml, socialHtml, lifeHtml, mountHtml, extraAct, type ExtraCtx } from '../ui/panels2'
import { Systems, HOME, HOME_DOOR } from './systems'
import { Townsfolk } from './townsfolk'
import { setNightGlow, tickAtmos, LampLights } from '../engine/atmos'
import { titleName } from '../content'
import { SideQuests } from './side'
import { checkSecrets, EGGS, type Egg } from './secrets'
import { buildTown, buildLandmark } from '../world/towns'
import { Travel, CORE_STONE, CORE_FERRY } from './travel'
import { trialQuests, masterGuide, mastersIn, masterOf, trialSpot } from './masters'
import type { EnemyKind } from '../data'
import { CTOWNS as CTOWNS_ALL, type CTown, desertK, snowK, jungleK, mushroomK, volcanoK, flowerK, savannaK } from '../world/continent'
import { Weather, type WeatherKind } from '../engine/weather'
import { CAVES, CAVE_LOOK, caveAt, caveDoor, type CaveLayout } from '../world/caves'
import { PERF } from '../engine/perf'
ITEMS.cave_gem = { id: 'cave_gem', name: '굴 결정', type: 'material', rarity: '희귀', desc: '깊은 굴 바닥에서 자란 빛나는 결정. 장인들이 비싸게 사 가요', price: 120 }

interface Npc { id: string; name: string; avatar: Avatar; pos: THREE.Vector3; label: HTMLDivElement; yaw: number }

const QI = (id: string) => QUESTS.findIndex((q) => q.id === id)
const DEN_OUTSIDE = new THREE.Vector3(PLACES.den.x + 9, 0, PLACES.den.y + 10)
// 모험가 길드 문 옆의 의뢰 게시판
const _sunDir = new THREE.Vector3()
const mixC = (night: number, day: number, duskC: number, d: number, dusk: number) => new THREE.Color(night).lerp(new THREE.Color(day), d).lerp(new THREE.Color(duskC), dusk * 0.55).getHex()
const BOARD_AT = { x: SPOTS.guildDoor.x - 4.6, z: SPOTS.guildDoor.z + 1.6, yaw: 0 }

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
  folk!: Townsfolk
  lampLights: LampLights | null = null
  side!: SideQuests
  guilds!: Guilds
  travel!: Travel
  realm?: RealmSys
  fog!: Fog
  private talkLock = 0
  readonly boardAt = BOARD_AT
  private borderT = 0
  shopStock?: string[]
  xpTable = XP_TABLE
  private npcLayer: HTMLDivElement
  private dialogOpen = false
  private menuOpen = false
  private stopT = 0
  private saveT = 0
  private t = 0
  private zone = ''
  private ended = false
  sys!: Systems
  get time() { return this.t }

  constructor(public renderer: Renderer, public world: World, public save: SaveData, vrm: ArrayBuffer | null, private exit: () => void) {
    this.scene = renderer.scene
    this.camera = renderer.camera
    this.fx = new Effects(this.scene, this.camera)
    if (save.settings.quality === 'high') { this.fx.flashLight = new THREE.PointLight(0xffffff, 0, 18, 1.5); this.scene.add(this.fx.flashLight) }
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
    // 옛 저장: 퀘스트 순서가 바뀌었으니 같은 퀘스트로 옮겨요
    if (!save.flags?.qv2) {
      const old = ['arrive', 'wolves', 'portal', 'mutants', 'report', 'den', 'boss', 'end']
      const id = old[save.quest]
      if (save.quest >= old.length) save.quest = QI('end') + 1
      else if (id && save.quest > 0) { save.quest = Math.max(0, QI(id)); save.questCount = 0 }
      ;(save.flags ??= {}).qv2 = true
    }
    // 4장에 숨 돌릴 퀘스트 셋이 들어가며 뒤쪽 순서가 셋 밀렸어요
    if (!save.flags?.qv3) {
      if (save.flags?.qv2 && save.quest > QI('c4_morg')) save.quest = Math.min(QUESTS.length, save.quest + 3)
      ;(save.flags ??= {}).qv3 = true
    }
    const gw = this
    this.wander = new Wander({ get save() { return gw.save }, groundAt: (x, z) => gw.world.groundAt(x, z), choose: (t, n, r) => gw.guilds.choose(t, n, r), talk: (l, d) => gw.talk(l, d), give: (id, n) => gw.give(id, n), giveWeapon: (r) => gw.giveWeapon(r), toast: (m) => gw.toast(m), log: (m) => gw.hud.log(m, 'sys'), rep: (id, n) => gw.rep.add(id, n), persist: () => gw.persist() })
    this.wander.refresh()
    this.buildNpcs()
    const gq = save.settings.quality === 'high' ? 'high' : 'low'
    this.folk = new Townsfolk(this.scene, this.world, this.npcLayer, gq)
    this.folk.addRealmFolk(gq)
    this.folk.hiddenRealm = (r) => !this.save.flags?.['realm_' + r]
    if (!SIDE.some((d) => d.id === REALM_SIDE[0].id)) SIDE.push(...REALM_SIDE)
    if (!SIDE.some((d) => d.type === 'trial')) SIDE.push(...trialQuests())
    this.setupSpawns()
    this.sys = new Systems(this)
    const g0 = this
    this.guilds = new Guilds({ get save() { return g0.save }, toast: (m) => this.toast(m), giveGold: (n) => this.giveGold(n), gainXp: (n) => this.player.gainXp(n), talk: (l, d) => this.talk(l, d), setDialogOpen: (on) => { this.dialogOpen = on }, persist: () => this.persist(),
      spawnBounty: (b) => this.spawnBounty(b),
      ambush: (x, z) => this.ambush(x, z), onTrade: () => this.extras?.progress('trade') })
    { const b = this.guilds.activeBounty(); if (b) this.spawnBounty(b) }
    this.events = new WorldEvents({
      playerPos: () => this.player.pos, inDungeon: () => this.world.inDungeon(this.player.pos.x),
      busy: () => !!this.enemies.boss() || this.dialogOpen || !this.canControl(),
      addSpawn: (k, x, z, lv) => this.enemies.addSpawn(k, x, z, false, lv),
      addNamed: (k, x, z, lv, n) => this.enemies.addNamed(k, x, z, lv, n),
      removeSpawn: (sp) => this.enemies.removeSpawn(sp),
      banner: (t, sub) => this.hud.banner(t, sub), toast: (m) => this.toast(m), log: (m) => this.hud.log(m, 'sys'),
      giveGold: (n) => this.giveGold(n), gainXp: (n) => this.player.gainXp(n), give: (id, n) => this.give(id, n),
      giveWeapon: (r) => this.giveWeapon(r), mark: () => {}, onSolved: () => { this.extras?.progress('event'); this.repHere(60) },
    })
    this.events.pending = g0.save.fieldEvent as FieldEventSave | undefined
    setTimeout(() => this.events.restore(), 3000)
    this.extras = new Extras({
      get save() { return g0.save }, toast: (m) => this.toast(m), banner: (t, sub) => this.hud.banner(t, sub),
      giveGold: (n) => this.giveGold(n), gainXp: (n) => this.player.gainXp(n), give: (id, n) => this.give(id, n), giveWeapon: (r) => this.giveWeapon(r),
      persist: () => this.persist(), talk: (l, d) => this.talk(l, d), choose: (t, n, r) => this.guilds.choose(t, n, r), recalc: () => this.player.recalc(),
      playerPos: () => this.player.pos,
      spawnGuard: (x, z, lv) => { for (let i = 0; i < 3; i++) { const a = i * 2.1; this.enemies.addSpawn((['skknight', 'skeleton', 'skmage'] as EnemyKind[])[i], x + Math.cos(a) * 7, z + Math.sin(a) * 7, false, lv) } },
      sparkle: (x, z) => { const v = new THREE.Vector3(x, this.world.groundAt(x, z) + 0.3, z); this.fx.embers(v, 0xffd76a, 10, 0.6, 2, 1.2); this.fx.ring(v, 0xffd76a, 1.6, 0.6) },
    })
    setTimeout(() => this.extras.login(), 4000)
    this.depth = new Depth({
      get save() { return g0.save }, scene: this.scene, player: () => this.player, inDungeon: (x) => this.world.inDungeon(x),
      addSpawn: (k, x, z, lv) => this.enemies.addSpawn(k, x, z, false, lv), addNamed: (k, x, z, lv, n) => this.enemies.addNamed(k, x, z, lv, n),
      removeSpawn: (sp) => this.enemies.removeSpawn(sp as never), spawnOf: (sp) => (sp as { enemy?: unknown }).enemy,
      fade: (fn) => this.fade(fn), banner: (t, sub) => this.hud.banner(t, sub), toast: (m) => this.toast(m), talk: (l, d) => this.talk(l, d), choose: (t, n, r) => this.guilds.choose(t, n, r),
      giveGold: (n) => this.giveGold(n), gainXp: (n) => this.player.gainXp(n), give: (id, n) => this.give(id, n), giveWeapon: (r) => this.giveWeapon(r),
      caveLight: (c) => { const L = CAVE_LOOK[c.def.theme]; this.renderer.hemi.color.set(L.light); this.renderer.hemi.groundColor.set(new THREE.Color(L.floor).multiplyScalar(0.6)) },
      zone: () => this.setZoneLook(), persist: () => this.persist(), level: () => this.save.level, onFloor: () => this.extras.progress('depth'),
    })
    this.fest = new Festival({
      get save() { return g0.save }, scene: this.scene, groundAt: (x, z) => this.world.groundAt(x, z),
      give: (id, n) => this.give(id, n), giveGold: (n) => this.giveGold(n), giveWeapon: (r) => this.giveWeapon(r),
      count: (id) => itemCount(g0.save, id), take: (id, n) => removeItem(g0.save, id, n),
      toast: (m) => this.toast(m), banner: (t, sub) => this.hud.banner(t, sub), talk: (l, d) => this.talk(l, d), choose: (t, n, r) => this.guilds.choose(t, n, r),
      persist: () => this.persist(),
    }, !!g0.save.festForce)
    this.world.colliders.push(...this.fest.colliders())
    this.aff = new Affinity({
      get save() { return g0.save }, talk: (l, d) => this.talk(l, d), choose: (t, n, r) => this.guilds.choose(t, n, r),
      count: (id) => itemCount(g0.save, id), take: (id, n) => removeItem(g0.save, id, n), give: (id, n) => this.give(id, n),
      giveGold: (n) => this.giveGold(n), giveWeapon: (r) => this.giveWeapon(r), banner: (t, sub) => this.hud.banner(t, sub), toast: (m) => this.toast(m),
      heart: (id) => { const n = this.npcs.find((x) => x.id === id); if (n) { const v = n.pos.clone().setY(n.pos.y + 2); this.fx.embers(v, 0xff7aa8, 14, 0.5, 2.5, 1.2) } },
      persist: () => this.persist(),
    })
    this.race = new Race({
      get save() { return g0.save }, scene: this.scene, player: () => this.player, groundAt: (x, z) => this.world.groundAt(x, z),
      riding: () => !!this.player.ride, toast: (m) => this.toast(m), banner: (t, sub) => this.hud.banner(t, sub), talk: (l, d) => this.talk(l, d),
      choose: (t, n, r) => this.guilds.choose(t, n, r), giveGold: (n) => this.giveGold(n), give: (id, n) => this.give(id, n), giveWeapon: (r) => this.giveWeapon(r),
      burst: (p, c) => { this.fx.burst(p, c, 2.6, 0.5); this.fx.ring(p, c, 4, 0.5) }, persist: () => this.persist(),
    })
    dmgHooks.mod = (k) => 1 + RESEARCH_BONUS[researchLv(g0.save.kills?.[k] ?? 0)] / 100
    this.rep = new Rep({ get save() { return g0.save }, giveGold: (n) => g0.giveGold(n), give: (id, n) => g0.give(id, n), giveWeapon: (r) => g0.giveWeapon(r), banner: (t, sub) => g0.hud.banner(t, sub), toast: (m) => g0.toast(m), persist: () => g0.persist() })
    this.cards = new Cards({ get save() { return g0.save }, choose: (t, n, r) => g0.guilds.choose(t, n, r), talk: (l, d) => g0.talk(l, d), toast: (m) => g0.toast(m), banner: (t, sub) => g0.hud.banner(t, sub), persist: () => g0.persist() })
    this.pets = new Pets({
      get save() { return g0.save }, scene: this.scene, player: () => this.player, groundAt: (x, z) => this.world.groundAt(x, z),
      count: (id) => itemCount(g0.save, id), take: (id, n) => removeItem(g0.save, id, n), giveGold: (n) => this.giveGold(n),
      banner: (t, sub) => this.hud.banner(t, sub), toast: (m) => this.toast(m), recalc: () => this.player.recalc(),
      sparkle: (p, c) => { this.fx.embers(p.clone().setY(p.y + 0.5), c, 24, 0.8, 4, 1.4); this.fx.ring(p, c, 3, 0.8); this.fx.pillar(p.clone(), c, 7, 1.4, 0.7) },
    })
    if (this.fest.on) setTimeout(() => this.toast('겨울 축제가 열렸어요! 교역 도시 공원의 큰 트리를 찾아가 보세요 (1월 7일까지)'), 6000)
    this.gathering = new Gathering({
      get save() { return g0.save }, time: () => this.time, playerPos: () => this.player.pos, groundAt: (x, z) => this.world.groundAt(x, z),
      isNight: () => this.isNight(), inDungeon: () => this.world.inDungeon(this.player.pos.x) || this.sys.inHome,
      addNode: (k, x, z, y) => this.sys.addNode(k, x, z, y), removeNode: (n) => this.sys.removeNode(n), setDialog: (on) => { this.dialogOpen = on },
      give: (id, n) => this.give(id, n), toast: (m) => this.toast(m), banner: (t, sub) => this.hud.banner(t, sub), lifeLv: () => lifeLevel(g0.save.life?.gather ?? 0),
      bobber: (x, y, z) => {
        const grp = new THREE.Group()
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8302a, roughness: 0.5 }))
        const bot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.5 }))
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), top.material); stick.position.y = 0.2
        grp.add(top, bot, stick)
        const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.32, 24), ringM); ring.rotation.x = -Math.PI / 2
        const lineG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
        const line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0xe8e4d8, transparent: true, opacity: 0.7 }))
        grp.position.set(x, y, z); ring.position.set(x, y + 0.02, z)
        this.scene.add(grp, ring, line)
        const p = this.player
        p.yaw = Math.atan2(x - p.pos.x, z - p.pos.z)
        return {
          update: (t, st, pull) => {
            const dip = st === 'bite' ? -0.14 + Math.sin(t * 22) * 0.06 : st === 'reel' ? -0.08 + Math.sin(t * 14) * 0.05 + (pull - 0.5) * 0.1 : Math.sin(t * 2.2) * 0.03
            grp.position.y = y + dip
            grp.position.x = x + (st === 'reel' ? Math.sin(t * 3.1) * 0.35 : 0)
            const k = (t * (st === 'wait' ? 0.6 : 1.6)) % 1
            ring.scale.setScalar(1 + k * (st === 'wait' ? 2 : 4)); ringM.opacity = (1 - k) * (st === 'wait' ? 0.35 : 0.7)
            ring.position.x = grp.position.x
            const a = lineG.attributes.position as THREE.BufferAttribute
            a.setXYZ(0, p.pos.x + Math.sin(p.yaw) * 0.6, p.pos.y + 1.6, p.pos.z + Math.cos(p.yaw) * 0.6); a.setXYZ(1, grp.position.x, grp.position.y + 0.3, grp.position.z); a.needsUpdate = true
          },
          remove: () => {
            this.scene.remove(grp, ring, line)
            for (const o of [top, bot, stick, ring, line] as THREE.Mesh[]) o.geometry.dispose()
            ;(top.material as THREE.Material).dispose(); (bot.material as THREE.Material).dispose(); ringM.dispose(); (line.material as THREE.Material).dispose()
          },
        }
      },
      onCatch: () => this.extras.progress('gather'), play: (a) => this.player.avatar.play(a, a === 'interact'), persist: () => this.persist(),
    })
    dailyHook.fn = (k) => this.extras.progress(k)
    this.side = new SideQuests({
      onSideDone: () => this.repHere(80),
      save: this.save,
      talk: (l, d) => this.talk(l, d),
      toast: (m) => this.toast(m),
      give: (id, n, from) => this.give(id, n, from),
      giveGold: (n) => this.giveGold(n),
      giveWeapon: (r, sl, from) => this.giveWeapon(r, sl, from),
      gainXp: (n) => this.player.gainXp(n),
      isNight: () => this.isNight(),
      playerPos: () => this.player.pos,
      persist: () => this.persist(),
      log: (m) => this.hud.log(m, 'sys'),
      setDialogOpen: (on) => { this.dialogOpen = on },
      spawnTrial: (kind, x, z, lv) => { this.enemies.addSpawn(kind as EnemyKind, x, z, false, lv); this.fx.pillar(new THREE.Vector3(x, this.world.groundAt(x, z), z), 0xffd27a, 8, 1.2, 0.6) },
      advance: (adv) => { this.advPick(adv) },
    })
    this.buildBoard()
    this.setupContinent()
    this.fog = new Fog(this.save.fog)
    this.realm = new RealmSys({
      save: this.save, world: this.world, scene: this.scene,
      hour: () => this.hour(), isNight: () => this.isNight(), emote: () => this.player.emote, playerPos: () => this.player.pos,
      give: (id, n, from) => this.give(id, n, from), talk: (l, d) => this.talk(l, d),
      banner: (t, sub) => this.hud.banner(t, sub), log: (m) => this.hud.log(m, 'sys'),
      ring: (pos, c) => this.fx.ring(pos, c, 8, 1.2), shake: (a) => this.shake(a), persist: () => { this.sys.checkAchievements(); this.persist() },
    })
    if (save.settings.quality === 'high') this.lampLights = new LampLights(this.scene, 6)
    if (vrm) this.player.avatar.loadVrm(vrm).catch(() => this.toast('VRM 모델을 불러오지 못했어요. 기본 모델로 할게요'))

    if (save.settings.online) {
      this.net = new Net(this.scene, this.camera, {
        chat: (from, text, party) => this.hud.log(`${party ? '[파티] ' : ''}${from}: ${text}`, party ? 'pt' : ''),
        system: (text) => this.hud.log(text, 'sys'),
        invite: (peerId, name) => this.hud.showInvite(name, () => this.net?.accept(peerId)),
        partyChanged: () => this.hud.renderParty(),
        peersChanged: () => {},
        mail: (from, text) => { this.save.mail!.push({ from, text, t: Date.now() }); this.hud.log(`${from}님에게서 편지가 왔어요. 메뉴 → 친구·길드`, 'sys'); this.persist() },
        guildInvite: (_id, from, guild) => this.hud.showInvite(`${from}님의 길드 「${guild}」`, () => { this.save.guild = guild; this.toast(`길드 「${guild}」에 들어갔어요`); this.persist() }),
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
    { const cv = caveAt(this.player.pos.x); if (cv) this.enterCave(cv, false); else if (this.world.inDungeon(this.player.pos.x)) this.enterDungeon(false) }
  }

  // ───── 대륙: 도시·이름난 곳을 가까이 가면 짓고, 멀어지면 치워요 ─────
  private setupContinent() {
    const st = this.world.stream
    const ctx = {
      tileMat: (n: string, t: number, r: number) => this.world.tileMat(n, t, r),
      quality: (this.save.settings.quality === 'high' ? 'high' : 'low') as 'high' | 'low',
      masters: (id: string) => mastersIn(id).map((m) => ({ name: m.name, title: m.title, outfit: m.outfit, body: m.body })),
      spawn: (k: EnemyKind, x: number, z: number, lv: number) => this.enemies.addSpawn(k, x, z, true, lv, 120),
      unspawn: (s: unknown) => this.enemies.removeSpawn(s as never),
    }
    st.spawns = this.enemies as never
    st.townBuilder = (t) => buildTown(t, ctx)
    st.markBuilder = (l) => buildLandmark(l, ctx)
    this.travel = new Travel({
      save: this.save, playerPos: () => this.player.pos, teleport: (x, z, yaw) => this.teleport(x, z, yaw),
      toast: (m) => this.toast(m), talk: (l, d) => this.talk(l, d), giveGold: (n) => this.giveGold(n), give: (id, n, f) => this.give(id, n, f),
      giveWeapon: (r, sl, f) => this.giveWeapon(r, sl, f), persist: () => this.persist(), setDialogOpen: (on) => { this.dialogOpen = on },
      ring: (p, c) => this.fx.ring(p, c, 8, 1.2),
    })
    st.onTownBuilt = (t: CTown, b) => { this.folk.addTown(t, b.spots.folk); this.travel.onTown(t, b) }
    st.onTownRemoved = (t: CTown) => { this.folk.removeTown(t.id); this.travel.offTown(t) }
    st.onMarkBuilt = (id, b) => this.travel.onMark(id, b)
    st.onMarkRemoved = (id) => this.travel.offMark(id)
    // 교역 도시의 이동 석판과 뱃사공
    const g = new THREE.Group()
    const stone = new THREE.MeshStandardMaterial({ color: 0x5a5a66, roughness: 0.8 })
    const rune = new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x4ab8ff, emissiveIntensity: 1.6 })
    const gy = this.world.groundAt(CORE_STONE.x, CORE_STONE.z)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.4, 8), stone); base.position.set(CORE_STONE.x, gy + 0.2, CORE_STONE.z)
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.65, 3.6, 4), stone); ob.position.set(CORE_STONE.x, gy + 2.2, CORE_STONE.z); ob.rotation.y = Math.PI / 4
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), rune); gem.position.set(CORE_STONE.x, gy + 4.4, CORE_STONE.z)
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.55), rune); r.position.set(CORE_STONE.x + Math.cos(i * Math.PI / 2 + Math.PI / 4) * 0.42, gy + 2.3 + (i % 2) * 0.5, CORE_STONE.z + Math.sin(i * Math.PI / 2 + Math.PI / 4) * 0.42); r.rotation.y = -i * Math.PI / 2 - Math.PI / 4; g.add(r) }
    g.add(base, ob, gem)
    g.traverse((o) => { o.castShadow = true })
    this.scene.add(g)
    this.world.colliders.push({ x: CORE_STONE.x, z: CORE_STONE.z, r: 1.2 })
    this.folk.addTown({ id: 'core_extra', x: 0, z: 0, r: 10, nation: 'trade' } as CTown, [{ name: '뱃사공 마루', role: 'ferry', body: 'm', x: CORE_FERRY.x - 1.2, z: CORE_FERRY.z - 1, yaw: Math.PI, outfit: '#2a3a5a', hat: 7 }])
    st.ensure(this.player.pos.x, this.player.pos.z)
  }
  /** 순간이동 (석판, 배, 관리자) */
  teleport(x: number, z: number, yaw?: number) {
    this.renderer.pauseMeasure()
    const p = this.player
    this.sys.dismount()
    if (p.boat) { if (this.boatMesh) this.scene.remove(this.boatMesh); p.boat = null }
    this.world.stream.ensure(x, z)
    p.pos.set(x, this.world.groundAt(x, z), z)
    p.vy = 0
    if (yaw !== undefined) { p.yaw = yaw; p.camYaw = yaw + Math.PI }
    this.setZoneLook()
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
    mk('leona', '레오나', { model: 1, body: 'f', style: 'peasant', hairStyle: 1, hair: '#d9b46a', skin: '#ffe9dc', outfit: '#d8dde8', height: 1.04, acc: { pauldron: true, bracer: true, belt: true, deco: 5 }, colors: { top: '#d8dde8', legs: '#3a4258', acc: '#2a5cb0' } }, -201, -26, Math.PI / 2, { name: '기사검', kind: 'shield', range: 2, speed: 1, power: 1 }, 'look')
    mk('felix', '펠릭스', { model: 0, body: 'm', style: 'peasant', hairStyle: 3, hair: '#3a2a20', skin: '#f2d2bc', outfit: '#6a4c8a', height: 1.0, acc: { hat: 3, deco: 2 } } as Look, -157, -204, 2.6, undefined, 'look')
    mk('sylvia', '실비아', { model: 1, body: 'f', style: 'ranger', hairStyle: 2, hair: '#1c1820', skin: '#f6dccb', outfit: '#2a2a34', height: 0.98, acc: { hood: true } } as Look, -138, -214, -1.2, { name: '단검', kind: 'dual', range: 2, speed: 1, power: 1 }, 'idle')
    mk('bram', '항구장 브람', { model: 0, body: 'm', style: 'peasant', hairStyle: 0, beard: true, hair: '#8a4a2a', skin: '#e8b898', outfit: '#2a4a6a', height: 1.08, acc: { hat: 7 } } as Look, SPOTS.bram.x, SPOTS.bram.z, Math.PI, undefined, 'fold')
    mk('gordon', '어부 고든', { model: 0, body: 'm', style: 'peasant', hairStyle: 4, beard: true, hair: '#b0a898', skin: '#d8a888', outfit: '#5a6a4a', height: 0.98, acc: { hat: 2 } } as Look, PLACES.hut.x + 3, PLACES.hut.y + 4, 0.6, undefined, 'idle')
    mk('masked', '가면 쓴 손님', { model: 0, body: 'm', style: 'ranger', hairStyle: 5, hair: '#1a1820', skin: '#d8d2dc', outfit: '#3a3446', height: 1.06, acc: { hood: true, pauldron: true } } as Look, PLACES.portal.x, PLACES.portal.y - 7, 0, undefined, 'channel')
    // 5장: 동쪽 제국 사람들
    const C = PLACES.cheongha
    mk('yeon', '연무진', { model: 0, body: 'm', style: 'ranger', hairStyle: 1, hair: '#141214', skin: '#f2d6c0', outfit: '#3a6a8a', height: 1.02, acc: { belt: true } } as Look, C.x + 4, C.y + 2, -1.2, { name: '청강검', kind: 'light', range: 2, speed: 1, power: 1 }, 'fold')
    mk('baek', '백리환', { model: 0, body: 'm', style: 'peasant', hairStyle: 5, hair: '#1a1818', skin: '#ecd4c0', outfit: '#5a2a4a', height: 1.05, acc: { hat: 4 } } as Look, C.x - 24, C.y - 20, 0, undefined, 'fold')
    mk('cheong', '청운자', { model: 0, body: 'm', style: 'peasant', hairStyle: 4, beard: true, hair: '#d8d4cc', skin: '#e8ccb4', outfit: '#d8d0b8', height: 0.98, acc: { hat: 2 } } as Look, PLACES.cpav.x, PLACES.cpav.y + 1.4, 0.4, undefined, 'sit')
    // 시즌 2: 설원 족장, 제국 조사관, 사막 정보상
    mk('depth', '균열 감시자 세라', { model: 1, body: 'f', style: 'peasant', hairStyle: 3, hair: '#d8d0e8', skin: '#f0dcd0', outfit: '#3a2a5a', height: 1.0, acc: { hood: true, belt: true }, colors: { top: '#3a2a5a', legs: '#2a2038', acc: '#9a7aff' } } as Look, 19, 17.5, -1.2, undefined, 'look')
    mk('wander', '떠돌이 상인 마르코', { model: 0, body: 'm', style: 'peasant', hairStyle: 4, beard: true, hair: '#6a4a2a', skin: '#e0b894', outfit: '#3a5a7a', height: 1.0, acc: { hat: 2, belt: true } } as Look, this.wander.pos.x, this.wander.pos.z, 0)
    mk('cards', '노름꾼 루크', { model: 1, body: 'm', style: 'peasant', hairStyle: 2, hair: '#3a2a1a', skin: '#e8c8a8', outfit: '#5a2a2a', height: 1.0, acc: { belt: true } } as Look, CARD_NPC.x, CARD_NPC.z, Math.PI * 0.8)
    mk('race', '경주 관리인 타냐', { model: 1, body: 'f', style: 'ranger', hairStyle: 1, hair: '#c86a2a', skin: '#f0d0b8', outfit: '#2a5a3a', height: 1.0, acc: { belt: true, bracer: true } } as Look, RACE_NPC.x, RACE_NPC.z, Math.PI)
    if (festivalOn() || this.save?.festForce) mk('fest', '눈꽃 요정 루미', { model: 1, body: 'f', style: 'peasant', hairStyle: 2, hair: '#f4f0ff', skin: '#f8e4dc', outfit: '#c8283a', height: 0.94, acc: { hood: true, belt: true }, colors: { top: '#c8283a', bottom: '#f4f0e8' } } as Look, FEST_NPC.x, FEST_NPC.z, 2.2)
    mk('arena', '투기장 관리인 볼크', { model: 0, body: 'm', style: 'ranger', hairStyle: 0, beard: true, hair: '#2a1a14', skin: '#d8a888', outfit: '#6a2a22', height: 1.12, acc: { pauldron: true, bracer: true, belt: true } } as Look, 16, 10, -1.2, { name: '투기장 도끼', kind: 'heavy', range: 2.4, speed: 0.8, power: 1.3 }, 'fold')
    mk('harald', '하랄드 아이스베인', { model: 0, body: 'm', style: 'ranger', hairStyle: 4, beard: true, hair: '#c8b8a0', skin: '#f0d0b8', outfit: '#5a4a3a', height: 1.14, acc: { pauldron: true, belt: true, hat: 7 }, colors: { top: '#6a5440', legs: '#3a3028', acc: '#e8e0d0' } } as Look, -890, -6915, 0, { name: '얼음 도끼', kind: 'heavy', range: 2.6, speed: 0.8, power: 1.3 } as Parameters<Avatar['setWeapon']>[0], 'fold')
    mk('soha', '은소하', { model: 1, body: 'f', style: 'peasant', hairStyle: 2, hair: '#141218', skin: '#f6e0d0', outfit: '#1c1c28', height: 1.0, acc: { hat: 4, belt: true }, colors: { top: '#1c1c28', legs: '#2a2a3a', acc: '#b89a50' } } as Look, -210, -7870, 0, undefined, 'look')
    mk('nadia', '나디아 사피르', { model: 1, body: 'f', style: 'ranger', hairStyle: 1, hair: '#2a1a14', skin: '#c89a78', outfit: '#c88a3a', height: 0.98, acc: { hood: true, belt: true, deco: 4 }, colors: { top: '#d89a48', legs: '#7a4a2a', acc: '#e8c060' } } as Look, -6744, -182, 0, undefined, 'idle')
    this.placeNpcs()
    // 전직 교관: 모험가 길드 앞
    mk('mentor', '교관 가렌', { model: 0, body: 'm', style: 'ranger', hairStyle: 0, beard: true, hair: '#6a5a4a', skin: '#e4bfa0', outfit: '#4a3a2a', height: 1.08, acc: { pauldron: true, belt: true } } as Look, 19, -11, Math.PI, { name: '대검', kind: 'heavy', range: 2, speed: 1, power: 1 }, 'fold')
    mk('merchant', '상인', { model: 2, body: 'm', style: 'peasant', hairStyle: 2, hair: '#5a3424', skin: '#f2d2bc', outfit: '#ffe7b0', height: 0.97 }, 9.5, -10, 2.4, undefined, 'counter')
  }

  // 이야기 진행에 따라 NPC가 자리를 옮겨요
  private placeNpcs() {
    const qi = this.save.quest
    const set = (id: string, x: number, z: number, yaw: number, show = true) => {
      const n = this.npcs.find((n) => n.id === id)
      if (!n) return
      n.pos.set(x, this.world.groundAt(x, z), z)
      n.avatar.root.position.copy(n.pos)
      n.avatar.root.rotation.y = n.yaw = yaw
      n.avatar.root.visible = show
      n.label.style.display = show ? '' : 'none'
      ;(n as Npc & { hidden?: boolean }).hidden = !show
    }
    // 레오나: 서쪽 왕국 기사단 초소 → 2장은 국경 마을 하젤 → 3장부터 다시 초소
    const { x: wx, y: wz } = PLACES.watch
    const { x: hx, y: hz } = PLACES.border
    if (qi >= QI('c2_hazel') && qi <= QI('c2_oath')) set('leona', hx + 4, hz + 7, 0.4)
    else set('leona', wx + 4, wz + 2, Math.PI / 2)
    // 실비아: 구릉에서 만난 뒤로 하젤에 머물러요
    set('sylvia', hx + 10, hz + 2, -1.2, qi > QI('c2_yeti'))
    set('felix', hx - 7, hz + 11, 2.6, qi >= QI('c2_hazel'))
    // 4장: 보름 밤, 유적 앞에 모두 모여요
    const { x: px, y: pz } = PLACES.portal
    if (qi >= QI('c4_ruin') && qi <= QI('c4_after')) {
      set('leona', px + 6, pz + 11, Math.PI * 0.85)
      set('felix', px - 5, pz + 9, Math.PI * 1.1)
      set('sylvia', px + 11, pz + 4, -Math.PI / 2)
    }
    set('masked', px, pz - 7, 0, qi >= QI('c4_ruin') && qi <= QI('c4_colossus'))
    // 5장
    const C = PLACES.cheongha
    const c5 = qi >= QI('c5_city')
    if (qi === QI('c5_night')) set('yeon', C.x + 20, C.y + 12, Math.PI, true)
    else set('yeon', C.x + 4, C.y + 2, -1.2, c5 && qi !== QI('c5_spar'))
    set('baek', C.x - 24, C.y - 20, 0, c5 && qi <= QI('c5_night'))
    if (qi <= QI('c5_road')) set('cheong', PLACES.egate.x - 7, PLACES.egate.y + 4, -Math.PI / 2, qi === QI('c5_road'))
    else set('cheong', PLACES.cpav.x, PLACES.cpav.y + 1.4, 0.4, true)
    this.world.setEastGate(qi > QI('c5_road'))
    // 6장: 회색바위 요새에 레오나, 연무진, 실비아가 모여요
    const F = PLACES.fort
    if (qi >= QI('c6_fort')) {
      set('leona', F.x + 4, F.y + 2, Math.PI * 0.9)
      set('yeon', F.x + 6, F.y + 6, -Math.PI / 2)
      set('sylvia', F.x - 8, F.y - 6, 0.6, qi >= QI('c6_rift2') && qi <= QI('c6_sylvia'))
    }
    // 7장: 태초의 문 남쪽 연합 야영지
    const K = PLACES.camp7, G7 = PLACES.gate7
    if (qi >= QI('c7_camp')) {
      set('leona', K.x - 4, K.y + 1, Math.PI, true)
      set('yeon', K.x + 5, K.y + 1, Math.PI, true)
      set('sylvia', K.x - 6, K.y - 4, 0.4, qi >= QI('c7_seal2'))
      const atGate = qi >= QI('c7_gate') && qi <= QI('c7_boss')
      if (qi <= QI('c7_boss')) set('orban', atGate ? G7.x + 5 : K.x + 1, atGate ? G7.y + 16 : K.y - 3, Math.PI, true)
    }
    if (qi > QI('c7_boss')) set('orban', 4, 6, 0.9, false)
    this.placeSeason2(set)
    set('masked', qi >= QI('c7_gate') && qi <= QI('c7_horde') ? G7.x : PLACES.portal.x, qi >= QI('c7_gate') && qi <= QI('c7_horde') ? G7.y + 2 : PLACES.portal.y - 7, 0, (qi >= QI('c4_ruin') && qi <= QI('c4_colossus')) || qi === QI('c7_gate'))
  }

  private setupSpawns() {
    // 늑대: 큰길 가에 몇 마리, 늑대 언덕에 무리
    const wolves = [[-128, -36], [-140, 14], [-150, -34], [-165, 20], [-182, 38], [-170, 48], [-192, 22], [-158, 40], [-200, 45], [-185, 8], [-215, 70], [-240, 95]]
    for (const [x, z] of wolves) this.enemies.addSpawn('wolf', x, z, true, 1)
    if (this.save.quest > QI('portal')) this.openPortalArea(false)
    // 2장: 묘지의 해골, 구릉의 설인
    const { x: gx, y: gz } = PLACES.grave
    for (const [dx, dz] of [[-8, -4], [6, -6], [-2, 5], [10, 4], [-12, 6], [2, -9], [-20, -10], [16, -12]]) this.enemies.addSpawn('skeleton', gx + dx, gz + dz, true, 1)
    for (const [dx, dz] of [[0, 0], [-14, 8]]) this.enemies.addSpawn('skknight', gx + dx, gz + dz, true, 1)
    const { x: yx, y: yz } = PLACES.yeti
    for (const [dx, dz] of [[0, 0], [-16, 6], [14, -4], [26, 8]]) this.enemies.addSpawn('yeti', yx + dx, yz + dz, true, 1)
    // 선돌, 봉인
    RUNE_STONES.forEach((_, i) => this.world.setRune(i, this.save.quest > QI('c2_runes') || !!this.save.flags?.['rune' + i]))
    if (this.save.quest === QI('c2_guard')) this.wakeGuardian(false)
    // 3장: 해안 야영지의 밀수꾼, 은신처의 해적
    const { x: cx, y: cz } = PLACES.camp
    for (const [dx, dz, k] of [[0, 0, 's'], [-8, 5, 's'], [7, 6, 'c'], [-4, -7, 's'], [10, -3, 'c'], [-12, -2, 's'], [3, 11, 'c']] as const) this.enemies.addSpawn(k === 's' ? 'smuggler' : 'corsair', cx + dx, cz + dz, true, 1)
    const { x: vx, y: vz } = PLACES.cove
    for (const [dx, dz] of [[-9, -6], [9, -5]]) this.enemies.addSpawn('corsair', vx + dx, vz + dz, true, 1)
    if (this.save.quest === QI('c3_captain')) this.wakeCaptain(false)
    // 4장: 고요한 숲의 가면 결사, 유적에서 쏟아지는 괴물
    const { x: fx0, y: fz0 } = PLACES.forest
    for (const [dx, dz, k] of [[-6, -4, 'c'], [8, -10, 'w'], [-14, -16, 'c'], [2, -22, 'w'], [-20, -6, 'c'], [12, 4, 'c'], [-4, 10, 'w'], [18, -18, 'c'], [-26, -24, 'w']] as const) this.enemies.addSpawn(k === 'c' ? 'cultist' : 'wraith', fx0 + dx, fz0 + dz, true, 1)
    this.world.setAltar(this.save.quest >= QI('c4_altar') && this.save.quest <= QI('c4_morg'))
    if (this.save.quest === QI('c4_morg')) this.wakeMorg(false)
    if (this.save.quest >= QI('c4_hold')) this.ruinWave()
    if (this.save.quest === QI('c4_colossus')) this.wakeColossus(false)
    // 5장: 흑풍채 산적, 대련, 두목, 밤의 자객
    const B = PLACES.bandit
    for (const [dx, dz] of [[-10, 6], [8, 10], [-4, -12], [12, -6], [-14, -4], [4, 14], [16, 4], [-8, 14], [0, -20], [18, -14]]) this.enemies.addSpawn('bandit', B.x + dx, B.y + dz, true, 1)
    if (this.save.quest === QI('c5_spar')) this.startSpar()
    if (this.save.quest === QI('c5_chief')) this.wakeChief(false)
    if (this.save.quest === QI('c5_night')) this.startNight(false)
    // 6장: 열린 차원문과 요새 습격
    ;(['c6_rift1', 'c6_rift2', 'c6_rift3'] as const).forEach((id, i) => { if (this.save.quest === QI(id)) this.openRift(i, false) })
    if (this.save.quest === QI('c6_siege')) this.startSiege(false)
    if (this.save.quest === QI('c6_boss')) this.wakeGrom(false)
    // 7장: 봉인 기둥과 태초의 문
    this.restoreGate7()
    this.restoreSeason2(false)
    CRATE_SPOTS.forEach((_, i) => this.world.setCrate(i, this.save.quest < QI('c3_crates') ? 0 : this.save.quest > QI('c3_crates') || this.save.flags?.['crate' + i] ? 2 : 1))
  }

  private startSpar() {
    this.enemies.removeSpawnsOf('duelist')
    const C = PLACES.cheongha
    this.enemies.addSpawn('duelist', C.x + 4, C.y + 2, false, 1)
    this.hint('spar', '연무진은 빠르지만 체력이 낮아요. 붉은 표시를 보고 피한 뒤 반격하세요')
  }
  private wakeChief(fresh: boolean) {
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf('banditchief')
    this.enemies.addSpawn('banditchief', PLACES.bandit.x, PLACES.bandit.y, false, 1)
    if (fresh) { this.shake(0.4); this.talk(DIALOG.c5_chief_wake) }
  }
  private startNight(talk = true) {
    const C = PLACES.cheongha
    this.enemies.removeSpawnsOf('assassin')
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.enemies.addSpawn('assassin', C.x + 24 + Math.cos(a) * 9, C.y + 10 + Math.sin(a) * 6, true, 1, 9) }
    // 밤으로 (자객은 밤에 와요)
    const h = this.hour(); if (h > 5 && h < 20) this.timeShift += (22 - h)
    if (talk) setTimeout(() => this.talk(DIALOG.c5_night_start), 600)
  }

  // ───── 6장 ─────
  private riftSpawns: unknown[] = []
  private clearRiftSpawns() { for (const s of this.riftSpawns) this.enemies.removeSpawn(s); this.riftSpawns = [] }
  private openRift(i: number, fresh: boolean) {
    this.clearRiftSpawns()
    const P = [PLACES.rift1, PLACES.rift2, PLACES.rift3][i]
    this.world.setRift(i, true)
    const kinds = ([['mutant', 'fiend', 'mutant', 'phantom'], ['darkknight', 'mutant', 'phantom', 'fiend', 'mutant'], ['mutant', 'phantom', 'golem', 'fiend', 'mutant', 'wraith']] as const)[i]
    kinds.forEach((k, j) => { const a = (j / kinds.length) * Math.PI * 2 + 0.3, r = 7 + (j % 2) * 4; this.riftSpawns.push(this.enemies.addSpawn(k, P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, true, 25 + i, 6)) })
    if (fresh) { this.shake(0.5); this.fx.ring(new THREE.Vector3(P.x, this.world.groundAt(P.x, P.y), P.y), 0xb050ff, 10, 1.2) }
  }
  private closeRift(i: number) {
    this.clearRiftSpawns()
    this.world.setRift(i, false)
    const P = [PLACES.rift1, PLACES.rift2, PLACES.rift3][i]
    this.fx.pillar(new THREE.Vector3(P.x, this.world.groundAt(P.x, P.y), P.y), 0xd8a0ff, 6, 1.5, 0.6)
  }
  private startSiege(fresh: boolean) {
    this.clearRiftSpawns()
    const F = PLACES.fort
    const kinds = ['mutant', 'phantom', 'fiend', 'golem', 'mutant', 'wraith', 'darkknight', 'mutant'] as const
    kinds.forEach((k, j) => { const a = (j / kinds.length) * Math.PI * 2, r = 12 + (j % 3) * 3; this.riftSpawns.push(this.enemies.addSpawn(k, F.x + Math.cos(a) * r, F.y + Math.sin(a) * r, true, 27, 5)) })
    for (let i = 0; i < 3; i++) this.world.setRift(i, true)
    if (fresh) this.shake(0.7)
  }
  private wakeGrom(fresh: boolean) {
    if (this.enemies.boss()) return
    this.clearRiftSpawns()
    this.enemies.removeSpawnsOf('behemoth')
    const F = PLACES.fort
    this.enemies.addSpawn('behemoth', F.x, F.y - 2, false, 1)
    if (fresh) {
      const fy = this.world.groundAt(F.x, F.y)
      this.fx.ring(new THREE.Vector3(F.x, fy, F.y - 2), 0xb050ff, 16, 1.4)
      this.shake(1)
      this.cine([
        { from: [F.x + 2, fy + 0.8, F.y + 14], to: [F.x + 1, fy + 1.2, F.y + 10], look: [F.x, fy + 1, F.y - 2], look2: [F.x, fy + 7, F.y - 2], dur: 2.8 },
        { from: [F.x + 20, fy + 12, F.y + 16], to: [F.x + 14, fy + 8, F.y + 18], look: [F.x, fy + 5, F.y - 2], dur: 2.2 },
      ], () => this.hint('grom', '그롬의 포효(큰 원)는 멀리 떨어지거나 구르기로 딱 맞춰 피하세요. 완벽 회피하면 그로기 게이지가 크게 차요'))
    }
  }

  // ═════ 길드: 현상 수배와 약탈자 ═════
  events!: WorldEvents
  extras!: Extras
  cards!: Cards
  rep!: Rep
  wander!: Wander
  private wanderT = 0
  private waterT = 0
  gathering!: Gathering
  depth!: Depth
  fest!: Festival
  pets!: Pets
  aff!: Affinity
  race!: Race
  private affBypass = false
  private bountySpawn: unknown = null
  private spawnBounty(b: Bounty) {
    if (this.bountySpawn) this.enemies.removeSpawn(this.bountySpawn)
    this.bountySpawn = this.enemies.addNamed(b.kind, b.x, b.z, b.lv, { id: b.id, name: b.name, hp: 5, atk: 1.5 })
  }
  private ambush(x: number, z: number) {
    const lv = Math.max(3, levelAtC(x, z))
    const kinds: EnemyKind[] = lv < 15 ? ['bandit', 'bandit', 'crossbowman'] : ['raider', 'bandit', 'crossbowman', 'berserker']
    kinds.forEach((k, i) => { const a = this.player.yaw + Math.PI * 0.6 + i * 0.7; this.enemies.addSpawn(k, x + Math.sin(a) * 16, z + Math.cos(a) * 16, false, lv) })
  }
  /** 길드 표시: 현상 수배(붉은 ◆)와 교역 목적지(초록 ◆) */
  sideMarkers(): { x: number; z: number; c: string }[] {
    const out: { x: number; z: number; c: string }[] = []
    const b = this.guilds.activeBounty(); if (b) out.push({ x: b.x, z: b.z, c: '#ff5a4a' })
    const ev = this.events?.marker(); if (ev) out.push(ev)
    const tm = this.extras?.marker(); if (tm) out.push(tm)
    if (this.wander) out.push({ x: this.wander.pos.x, z: this.wander.pos.z, c: '#c07aff' })
    const t = this.guilds.cargoDest(this.player.pos.x, this.player.pos.z); if (t) out.push({ x: t.x, z: t.z, c: '#7ae08a' })
    return out
  }

  // ═════ 시즌 2 「달아오르는 국경」 ═════
  private placeSeason2(set: (id: string, x: number, z: number, yaw: number, show?: boolean) => void) {
    const qi = this.save.quest
    const SK = { x: -890, z: -6915 }, FR = { x: -900, z: -7400 }, CV = { x: -6744, z: -182 }, ST = { x: -9600, z: -300 }
    // 하랄드: 스칼드에 있다가, 균열로 함께 가요
    const haraldAtRift = qi >= QI('c8_rift') && qi <= QI('c9_soha')
    set('harald', haraldAtRift ? FR.x + 8 : SK.x, haraldAtRift ? FR.z + 28 : SK.z, haraldAtRift ? Math.PI * 0.9 : 0, qi >= QI('c8_skald'))
    // 은소하: 서리 균열에서 처음 만나고, 9장에는 모래 속 균열에 먼저 가 있어요
    if (qi >= QI('c9_temple')) set('soha', ST.x - 6, ST.z + 26, Math.PI, true)
    else set('soha', FR.x - 10, FR.z + 30, Math.PI, qi >= QI('c8_rift') && qi <= QI('c9_soha'))
    // 나디아: 교역소 → 모래 속 균열까지 안내해요
    if (qi >= QI('c9_temple')) set('nadia', ST.x + 8, ST.z + 28, Math.PI * 1.1, true)
    else set('nadia', CV.x, CV.z, 0.3, qi >= QI('c9_caravan'))
    // 레오나와 연무진: 시즌 2 동안 결정을 쫓아요
    if (qi >= QI('c8_rift') && qi < QI('c9_temple')) set('leona', FR.x + 2, FR.z + 31, Math.PI, true)
    if (qi >= QI('c9_temple')) { set('leona', ST.x + 2, ST.z + 30, Math.PI, true); set('yeon', ST.x - 2, ST.z + 30, Math.PI, true) }
    else if (qi >= QI('c8_leona')) set('yeon', PLACES.camp7.x + 5, PLACES.camp7.y + 1, Math.PI, qi < QI('c8_skald'))
    if (qi >= QI('c8_note') && qi < QI('c8_rift')) set('leona', PLACES.camp7.x - 4, PLACES.camp7.y + 1, Math.PI, false)
  }
  private s2Spawns: unknown[] = []
  private clearS2() { for (const s of this.s2Spawns) this.enemies.removeSpawn(s); this.s2Spawns = [] }
  private s2Ring(kinds: EnemyKind[], cx: number, cz: number, r0: number, lv: number, every = 6) {
    kinds.forEach((k, j) => { const a = (j / kinds.length) * Math.PI * 2 + 0.4, r = r0 + (j % 3) * 4; this.s2Spawns.push(this.enemies.addSpawn(k, cx + Math.cos(a) * r, cz + Math.sin(a) * r, true, lv + (j % 3), every)) })
  }
  /** 이야기 진행에 맞춰 시즌 2 괴물을 다시 깔아요 (불러오기, 단계 넘어갈 때) */
  private restoreSeason2(fresh: boolean) {
    this.clearS2()
    const qi = this.save.quest
    if (qi === QI('c8_hunt')) this.s2Ring(['snowyeti', 'yeti', 'mutant', 'snowyeti', 'wolf', 'mutant', 'yeti', 'snowyeti'], -1400, -6600, 10, 38, 5)
    if (qi === QI('c8_guard')) this.s2Ring(['snowyeti', 'mutant', 'golem', 'phantom', 'yeti', 'mutant', 'snowyeti', 'wraith'], -900, -7400, 9, 40, 5)
    if (qi === QI('c8_boss')) this.wakeS2Boss('frostgiant', -900, -7405, fresh)
    if (qi === QI('c9_raid')) this.s2Ring(['raider', 'bandit', 'crossbowman', 'raider', 'berserker', 'bandit', 'crossbowman', 'raider'], -7600, -300, 9, 41, 5)
    if (qi === QI('c9_guard')) this.s2Ring(['spikeblob', 'mutant', 'skknight', 'fiend', 'spikeblob', 'mutant', 'skmage', 'drake'], -9600, -300, 9, 43, 5)
    if (qi === QI('c9_boss')) this.wakeS2Boss('sandwyrm', -9600, -305, fresh)
  }
  private wakeS2Boss(kind: 'frostgiant' | 'sandwyrm', x: number, z: number, fresh: boolean) {
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf(kind)
    this.s2Spawns.push(this.enemies.addSpawn(kind, x, z, false, 1))
    if (!fresh) return
    const y = this.world.groundAt(x, z)
    this.fx.ring(new THREE.Vector3(x, y, z), kind === 'frostgiant' ? 0x80d8ff : 0xffa040, 18, 1.6)
    this.shake(1)
    this.cine([
      { from: [x + 3, y + 1, z + 18], to: [x + 2, y + 1.6, z + 13], look: [x, y + 2, z], look2: [x, y + 9, z], dur: 3 },
      { from: [x + 24, y + 14, z + 18], to: [x + 16, y + 9, z + 22], look: [x, y + 6, z], dur: 2.2 },
    ], () => this.hint('s2boss', kind === 'frostgiant' ? '이미르의 「눈사태」는 넓게 퍼져요. 가장자리로 빠지거나 완벽 회피로 피하세요' : '사르칸이 모래 밑으로 숨으면 발밑을 보세요. 땅이 꿈틀대는 곳에서 솟아올라요'))
  }
  private s2Match(target: string | undefined, e: Enemy) {
    const P = target === 'n_hunt' ? [-1400, -6600] : target === 'n_rift' ? [-900, -7400] : target === 's_raid' ? [-7600, -300] : target === 's_temple' ? [-9600, -300] : null
    return !!P && !e.isBoss && Math.hypot(e.pos.x - P[0], e.pos.z - P[1]) < 60
  }
  /** 시즌 2 퀘스트 단계 넘기기: 다음 단계 괴물도 함께 준비해요 */
  private advance2() { this.advance(); this.restoreSeason2(true) }

  // ───── 7장 ─────
  private restoreGate7() {
    const qi = this.save.quest
    const done = (i: number) => qi > QI((['c7_seal1', 'c7_seal2', 'c7_seal3'] as const)[i])
    for (let i = 0; i < 3; i++) this.world.setSeal7(i, qi >= QI('c7_camp') && qi < QI('c7_gate') && !done(i), done(i) && qi < QI('c7_gate'))
    if (qi >= QI('c7_camp') && qi < QI('c7_gate')) this.world.setGate7(0.12)
    if (qi === QI('c7_horde') || qi === QI('c7_boss')) this.world.setGate7(1)
    if (qi === QI('c7_seal1')) this.openSeal(0, false)
    if (qi === QI('c7_seal2')) this.openSeal(1, false)
    if (qi === QI('c7_seal3')) this.openSeal(2, false)
    if (qi === QI('c7_horde')) this.startHorde(false)
    if (qi === QI('c7_boss')) this.wakeDevourer(false)
  }
  private openSeal(i: number, fresh: boolean) {
    this.clearRiftSpawns()
    const P = [PLACES.seal1, PLACES.seal2, PLACES.seal3][i]
    this.world.setSeal7(i, true, false)
    const kinds = ([['mutant', 'fiend', 'mutant', 'darkknight', 'phantom', 'fiend', 'mutant'], ['greatknight', 'mutant', 'fiend', 'warlock', 'mutant', 'phantom', 'darkknight', 'fiend'], ['cultist', 'warlock', 'darkknight', 'cultist', 'wraith', 'warlock', 'cultist', 'darkknight', 'wraith']] as const)[i]
    kinds.forEach((k, j) => { const a = (j / kinds.length) * Math.PI * 2 + 0.5, r = 6 + (j % 3) * 3; this.riftSpawns.push(this.enemies.addSpawn(k, P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, true, 30 + i, 7)) })
    if (fresh) { this.shake(0.4); this.fx.ring(new THREE.Vector3(P.x, this.world.groundAt(P.x, P.y), P.y), 0xb050ff, 9, 1.1) }
  }
  private sealDone(i: number) {
    this.clearRiftSpawns()
    this.world.setSeal7(i, false, true)
    const P = [PLACES.seal1, PLACES.seal2, PLACES.seal3][i]
    this.fx.pillar(new THREE.Vector3(P.x, this.world.groundAt(P.x, P.y), P.y), 0x80e0ff, 8, 1.6, 0.8)
  }
  private startHorde(fresh: boolean) {
    this.clearRiftSpawns()
    const G = PLACES.gate7
    const kinds = ['mutant', 'fiend', 'darkknight', 'mutant', 'phantom', 'greatknight', 'fiend', 'mutant', 'warlock', 'wraith'] as const
    kinds.forEach((k, j) => { const a = -Math.PI / 2 + (j / kinds.length - 0.5) * 2.4, r = 8 + (j % 3) * 5; this.riftSpawns.push(this.enemies.addSpawn(k, G.x + Math.cos(a) * r, G.y + 6 + Math.sin(a) * r * 0.5, true, 32, 4)) })
    if (fresh) this.shake(0.8)
  }
  private wakeDevourer(fresh: boolean) {
    if (this.enemies.boss()) return
    this.clearRiftSpawns()
    this.enemies.removeSpawnsOf('devourer')
    const G = PLACES.gate7
    this.enemies.addSpawn('devourer', G.x, G.y + 2, false, 1)
    if (fresh) {
      const gy = this.world.groundAt(G.x, G.y)
      this.fx.ring(new THREE.Vector3(G.x, gy, G.y + 2), 0xb050ff, 22, 1.6)
      this.shake(1.2)
      this.cine([
        { from: [G.x + 3, gy + 1, G.y + 26], to: [G.x + 2, gy + 1.5, G.y + 20], look: [G.x, gy + 4, G.y], look2: [G.x, gy + 12, G.y], dur: 3 },
        { from: [G.x - 26, gy + 14, G.y + 22], to: [G.x - 18, gy + 9, G.y + 26], look: [G.x, gy + 8, G.y], dur: 2.4 },
      ], () => this.hint('devourer', '탐식자는 촉수를 불러내요. 촉수부터 끊어 내고, 땅에 뜨는 표시를 보고 피하세요. 분노하면 고리 모양으로 공격해요 — 가운데나 바깥이 안전해요'))
    }
  }
  private orbanTaken() {
    const G = PLACES.gate7, gy = this.world.groundAt(G.x, G.y)
    const o = this.npcs.find((n) => n.id === 'orban')
    this.talk(DIALOG.c7_boss_done.slice(0, 3), () => {
      this.cine([
        { from: [G.x + 12, gy + 4, G.y + 26], to: [G.x + 6, gy + 6, G.y + 22], look: o ? [o.pos.x, o.pos.y + 1.4, o.pos.z] : [G.x, gy + 2, G.y + 10], look2: [G.x, gy + 12, G.y - 4], dur: 3.4 },
      ], () => {
        if (o) { this.fx.burst(o.pos.clone().setY(o.pos.y + 1.2), 0xb050ff, 3); o.avatar.root.visible = false; o.label.style.display = 'none' }
        this.talk(DIALOG.c7_boss_done.slice(3, 4), () => {
          this.world.setGate7(1, 1)
          this.cine([
            { from: [G.x, gy + 8, G.y + 34], to: [G.x, gy + 12, G.y + 18], look: [G.x, gy + 13, G.y - 4], dur: 4.5 },
          ], () => this.talk(DIALOG.c7_boss_done.slice(4), () => {
            this.world.setGate7(0, 0)
            this.shake(1.4)
            for (let i = 0; i < 3; i++) this.world.setSeal7(i, false, false)
            this.advance(); this.placeNpcs()
          }))
        })
      })
    })
  }

  private wakeCaptain(fresh: boolean) {
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf('captain')
    this.enemies.addSpawn('captain', PLACES.cove.x, PLACES.cove.y + 4, false, 1)
    if (fresh) { this.shake(0.5); this.hint('captain', '선장은 체력이 절반 아래가 되면 바닷속 촉수를 불러내요. 붉은 원이 보이면 바로 피하세요') }
  }

  private wakeMorg(fresh: boolean) {
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf('morg')
    this.enemies.addSpawn('morg', PLACES.altar.x, PLACES.altar.y + 4, false, 1)
    if (fresh) { this.shake(0.4); this.hint('morg', '모르그는 체력이 절반 아래가 되면 가면 문양을 여러 개 불러내요. 원이 겹치지 않는 곳으로 피하세요') }
  }

  // 유적 둘레에서 괴물이 계속 쏟아져요 (4장 뒤로는 유적이 사냥터가 돼요)
  private ruinWave() {
    if ((this as unknown as { _wave?: boolean })._wave) return
    ;(this as unknown as { _wave?: boolean })._wave = true
    const { x, y } = PLACES.portal
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4, r = 11 + (i % 2) * 4
      this.enemies.addSpawn((['wraith', 'cultist', 'mutant'] as const)[i % 3], x + Math.cos(a) * r, y + Math.sin(a) * r, true, 2, 7)
    }
  }

  private wakeColossus(fresh: boolean) {
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf('colossus')
    this.enemies.addSpawn('colossus', PLACES.portal.x, PLACES.portal.y - 2, false, 1)
    if (fresh) {
      const { x: ux, y: uz } = PLACES.portal, uy = this.world.groundAt(ux, uz)
      this.shake(0.9); this.fx.ring(new THREE.Vector3(ux, uy, uz - 2), 0x9a4aff, 14, 1.4)
      this.cine([
        { from: [ux + 3, uy + 0.6, uz + 9], to: [ux + 2, uy + 0.8, uz + 7], look: [ux, uy + 2, uz - 2], look2: [ux, uy + 8, uz - 2], dur: 2.6 },
        { from: [ux + 18, uy + 4, uz + 10], to: [ux + 12, uy + 3, uz + 14], look: [ux, uy + 5, uz - 2], dur: 2.2 },
      ], () => this.shake(0.5))
    }
    if (fresh) { this.shake(0.8); this.hint('colossus', '거신의 지진(큰 원)은 몸에서 멀리 떨어져야 피할 수 있어요. 체력이 절반 아래면 하늘에서 결정이 쏟아져요') }
  }

  private openPortalArea(fresh: boolean) {
    this.world.openPortal()
    const { x, y } = PLACES.portal
    const pts = [[x + 6, y + 8], [x - 7, y + 6], [x + 2, y - 9], [x - 9, y - 5]]
    for (const [px, pz] of pts) this.enemies.addSpawn('mutant', px, pz, true, 2)
    if (fresh) this.shake(0.6)
  }

  private wakeGuardian(fresh: boolean) {
    this.world.setSeal(true)
    if (this.enemies.boss()) return
    this.enemies.removeSpawnsOf('guardian')
    this.enemies.addSpawn('guardian', PLACES.dragon.x + 2, PLACES.dragon.y, false, 1)
    if (fresh) { this.shake(0.7); this.hint('guardian', '수호자의 숨결(부채꼴)과 룬 기둥(원)은 붉은 표시를 보고 피하세요. 체력이 절반 아래면 더 사나워져요') }
  }

  // ───── EnemyHost / PlayerHost ─────
  get playerPos() { return this.player.pos }
  playerAlive() { return !this.player.dead }
  hurtPlayer(dmg: number, from: THREE.Vector3) { this.player.hurt(dmg, from) }
  shake(a: number) { if (this.save.settings.hitFx === 'full') this.player.addShake(a) }
  // ───── 보스전 연출 ─────
  private bulletT = 0
  perfectDodge(from: THREE.Vector3) {
    this.bulletT = 0.9
    this.hud.perfectFlash()
    const b = this.enemies.boss()
    if (b && b.pos.distanceTo(this.player.pos) < 30) b.addStagger(16)
  }
  bossEvent(e: Enemy, kind: 'intro' | 'phase2' | 'phase3' | 'groggy' | 'perfect' | 'summon' | 'dead') {
    const TITLE: Partial<Record<string, string>> = { behemoth: '차원의 균열에서 기어 나온 것', boss: '차원문의 파수꾼', guardian: '고대 유적의 수호신', captain: '검은 돛의 선장', morg: '가면 교단의 사도', colossus: '결정의 거신', banditchief: '흑풍채의 두목', devourer: '차원문 너머의 굶주림' }
    if (kind === 'intro') { this.hud.bossCard(TITLE[e.def.kind] ?? '강대한 적', e.def.name); this.bulletT = Math.max(this.bulletT, 0.6) }
    if (kind === 'phase2') this.hud.bossCard('분노', e.def.name)
    if (kind === 'phase3') { this.hud.bossCard('광폭화 — 공격이 훨씬 빨라져요', e.def.name); this.bulletT = 0.8 }
    if (kind === 'summon') {
      // 탐식자가 촉수를 불러내요: 보스 둘레에 셋 (이미 많으면 안 불러요)
      const alive = this.enemies.enemies.filter((x) => x.def.kind === 'tendril' && x.alive).length
      for (let i = alive; i < 4 && i < alive + 3; i++) {
        const a = Math.random() * Math.PI * 2, d = 8 + Math.random() * 6
        const x = e.pos.x + Math.cos(a) * d, z = e.pos.z + Math.sin(a) * d
        this.enemies.addSpawn('tendril', x, z, false)
        this.fx.pillar(new THREE.Vector3(x, this.world.groundAt(x, z), z), 0xb050ff, 6, 1, 0.6)
      }
      this.toast('땅속에서 촉수가 솟아올라요!')
    }
    if (kind === 'dead') {
      // 마지막 일격: 시간이 느려지고, 빛기둥과 함께 토벌 표시
      this.bulletT = Math.max(this.bulletT, 1.8)
      this.stopT = Math.max(this.stopT, 0.18)
      this.fx.pillar(e.pos, 0xffe0a0, 14, 2.4, 1.2)
      this.fx.ring(e.pos, 0xffe0a0, 16, 1.2)
      this.shake(0.8)
      setTimeout(() => this.hud.bossCard('토벌 성공', e.def.name), 500)
    }
    if (kind === 'groggy') { this.toast(`${e.def.name}이(가) 쓰러졌어요! 지금 몰아치세요`); this.stopT = Math.max(this.stopT, 0.25) }
  }
  chain(n: number, broke = false) { this.hud.chain(n, broke) }
  bossCall(text: string) { this.hud.bossCall(text) }
  summon(e: Enemy, kind: EnemyKind, n: number) {
    const alive = this.enemies.enemies.filter((x) => x.def.kind === kind && x.alive && x.pos.distanceTo(e.pos) < 40).length
    for (let i = alive; i < 4 && i < alive + n; i++) {
      const a = Math.random() * Math.PI * 2, d = 5 + Math.random() * 4
      const x = e.pos.x + Math.cos(a) * d, z = e.pos.z + Math.sin(a) * d
      const s = this.enemies.addSpawn(kind, x, z, false, e.lv)
      ;(s as { timer: number }).timer = 0.4
      this.fx.burst(new THREE.Vector3(x, this.world.groundAt(x, z) + 0.5, z), 0xb09070, 1.2)
    }
  }
  hitStop(t: number) { if (this.save.settings.hitFx === 'full') this.stopT = Math.max(this.stopT, t) }
  toast(msg: string) { this.hud.toast(msg) }
  hint(id: string, msg: string) { this.hud.hint(id, msg) }
  canControl() { return !this.dialogOpen && !this.menuOpen && !this.sys?.photo && !this.cut }

  // ───── 짧은 카메라 연출 (컷신) ─────
  private cut: { shots: { from: THREE.Vector3; to: THREE.Vector3; look: THREE.Vector3; look2?: THREE.Vector3; dur: number }[]; i: number; t: number; last?: number; done?: () => void } | null = null
  cine(shots: { from: [number, number, number]; to: [number, number, number]; look: [number, number, number]; look2?: [number, number, number]; dur: number }[], done?: () => void) {
    const V = (a: [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2])
    this.cut = { shots: shots.map((s) => ({ from: V(s.from), to: V(s.to), look: V(s.look), look2: s.look2 && V(s.look2), dur: s.dur })), i: 0, t: 0, done }
    document.body.classList.add('cine')
  }
  private updateCine(_dt: number) {
    const c = this.cut
    if (!c) return
    // 느린 기기에서도 연출 길이가 같게 실제 시간으로 재요
    const now = performance.now() / 1000
    c.t += Math.min(0.5, now - (c.last ?? now)); c.last = now
    let s = c.shots[c.i]
    if (c.t >= s.dur) {
      c.i++; c.t = 0
      if (c.i >= c.shots.length || this.input.consume('interact')) { this.cut = null; document.body.classList.remove('cine'); c.done?.(); return }
      s = c.shots[c.i]
    }
    const k = c.t / s.dur, e = k * k * (3 - 2 * k)
    this.camera.position.lerpVectors(s.from, s.to, e)
    this.camera.lookAt(s.look2 ? s.look.clone().lerp(s.look2, e) : s.look)
  }

  onDeath() {
    this.hud.setDead(true)
    this.guilds.onDeath()
    if (this.arena) { this.arenaDied = true }
    if (this.depth?.active) this.depthDied = true
  }

  private arenaDied = false
  private depthDied = false
  onRespawn() {
    this.hud.setDead(false)
    if (this.depthDied) { this.depthDied = false; const r = this.depth.ret.clone(); this.depth.leave('쓰러졌어요'); this.player.respawn(r.setY(this.world.groundAt(r.x, r.z))); this.setZoneLook(); return }
    if (this.arena && this.arenaDied) { this.arenaDied = false; const a = this.arena; this.arenaEnd('쓰러졌어요'); this.player.respawn(a.ret.clone().setY(this.world.groundAt(a.ret.x, a.ret.z))); this.setZoneLook(); return }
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
    this.hud.loot(`${from ? from + ' ' : ''}${it.name}${n > 1 ? ' ×' + n : ''}`, RARITY_COLOR[it.rarity], itemIcon(id, 'sm'))
    // 희귀 이상 장비는 쓰러진 자리에 등급 색 빛기둥이 솟아요
    if ((it.type === 'weapon' || it.type === 'armor') && ['희귀', '영웅', '전설'].includes(it.rarity) && this.lootAt) {
      const c = new THREE.Color(RARITY_COLOR[it.rarity]).getHex(), big = it.rarity === '전설'
      this.fx.pillar(this.lootAt.clone(), c, big ? 14 : 9, big ? 2.4 : 1.6, 0.85)
      this.fx.ring(this.lootAt.clone(), c, big ? 5 : 3, 0.9)
      this.fx.embers(this.lootAt.clone().setY(this.lootAt.y + 0.5), c, big ? 26 : 14, 0.8, big ? 6 : 4, 1.6)
      if (big) { this.shake(0.25); this.toast(`전설 장비 「${it.name}」!`) }
    }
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
    if (pick.uniq) { this.hud.banner(`전설 무기 「${pick.name}」`, `고유 효과 「${UNIQUES[pick.uniq].name}」 — ${UNIQUES[pick.uniq].desc}`); this.fx.pillar(this.player.pos, 0xffb347, 8, 1.0, 0.4) }
    this.hint('inv', '새 무기를 얻었어요! 메뉴(Tab)의 인벤토리에서 바꿔 낄 수 있어요')
  }

  private repHere(n: number) { const p = this.player.pos; if (!this.world.inDungeon(p.x)) this.rep?.add(nationAt(p.x, p.z).id, n) }
  private lootAt: THREE.Vector3 | null = null
  private drop(e: Enemy) {
    this.lootAt = e.pos.clone()
    try { this.dropInner(e) } finally { this.lootAt = null }
  }
  private dropInner(e: Enemy) {
    if (e.bounty === 'hall_boss') return // 기억의 전당 보상은 전당에서 따로 줘요
    const r = Math.random
    const k = e.def.kind
    // 정예·희귀는 금화와 장비를 확실히 더 줘요
    if (r() < (e.rank === 'rare' ? 0.5 : e.rank === 'elite' ? 0.08 : 0.004)) this.give('tmap', 1)
    if (e.rank !== 'normal') {
      const nat = nationAt(e.pos.x, e.pos.z).biome
      const local = nat === 'snow' ? 'frost' : nat === 'desert' ? 'wind' : null
      if (e.rank === 'rare') { if (r() < 0.06) this.give(randomSetPiece('dragon')); else if (r() < 0.3) this.give(randomSetPiece(local ?? (r() < 0.5 ? 'frost' : 'wind'))) }
      else if (local && r() < 0.06) this.give(randomSetPiece(local))
    }
    if (e.rank === 'elite') { this.giveGold(40 + e.lv * 6); this.giveWeapon(r() < 0.25 ? '영웅' : '희귀'); if (r() < 0.6) this.give('mutant_shard', 2) }
    if (e.rank === 'rare' && r() < 0.4) this.give(r() < 0.3 ? 'pet_egg_gold' : 'pet_egg', 1)
    // 밤 사냥: 금화를 조금 더, 가끔 달빛 조각. 그믐달의 사냥감은 달빛 조각을 꼭 줘요
    if (e.night) {
      this.giveGold(Math.max(2, Math.round(e.lv * 0.8)))
      if (e.moon) { this.give('moon_shard', 2 + (r() < 0.4 ? 1 : 0)); this.toast('그믐달의 사냥감을 쓰러뜨렸어요! 달빛 조각은 공방에서 귀한 것으로 바꿀 수 있어요') }
      else if (r() < (e.rank === 'elite' ? 0.25 : 0.015)) this.give('moon_shard', 1)
    }
    if (e.rank === 'elite' && r() < 0.03) this.give('pet_egg', 1)
    if (e.rank === 'rare') { this.giveGold(200 + e.lv * 20); this.giveWeapon(r() < 0.35 ? '전설' : '영웅'); this.give('mutant_shard', 4); this.toast(`희귀 몬스터 「${e.def.name}」를 쓰러뜨렸어요!`) }
    if (k === 'wolf') {
      this.giveGold(3 + Math.floor(r() * 4))
      if (r() < 0.5) this.give('wolf_fang')
      if (r() < 0.45) this.give('meat')
      if (r() < 0.04) this.give('g_leather_cap'); else if (r() < 0.02) this.give('g_wolf_hood')
      if (r() < 0.05) this.giveWeapon('고급')
    } else if (k === 'mutant') {
      this.giveGold(8 + Math.floor(r() * 7))
      if (r() < 0.6) this.give('mutant_shard')
      if (r() < 0.05) this.give('g_jade'); else if (r() < 0.04) this.give('g_iron_helm')
      if (r() < 0.08) this.giveWeapon('고급'); else if (r() < 0.04) this.giveWeapon('희귀')
    } else if (k === 'skeleton' || k === 'skknight') {
      this.giveGold(14 + Math.floor(r() * 10) + (k === 'skknight' ? 12 : 0))
      if (r() < 0.04) this.give('g_iron_helm')
      if (r() < 0.07) this.giveWeapon('희귀'); else if (r() < 0.1) this.giveWeapon('고급')
    } else if (k === 'yeti') {
      this.giveGold(30 + Math.floor(r() * 16))
      if (r() < 0.5) this.give('meat', 2)
      if (r() < 0.1) this.giveWeapon('희귀'); else if (r() < 0.03) this.giveWeapon('영웅')
    } else if (k === 'smuggler' || k === 'corsair') {
      this.giveGold(40 + Math.floor(r() * 24))
      if (r() < 0.25) this.give('mutant_shard')
      if (r() < 0.04) this.give('g_chain')
      if (r() < 0.1) this.giveWeapon('희귀'); else if (r() < 0.04) this.giveWeapon('영웅')
    } else if (k === 'cultist' || k === 'wraith') {
      this.giveGold(48 + Math.floor(r() * 26))
      if (r() < 0.35) this.give('mutant_shard')
      if (r() < 0.05) this.give('g_shard_ring'); else if (r() < 0.04) this.give('g_robe')
      if (r() < 0.1) this.giveWeapon('희귀'); else if (r() < 0.05) this.giveWeapon('영웅')
    } else if (k === 'morg') {
      this.giveGold(1000)
      this.give('mutant_shard', 5)
      this.giveWeapon('영웅'); this.giveWeapon('영웅')
      if (r() < 0.5) this.giveWeapon('전설')
    } else if (k === 'colossus') {
      this.giveGold(1600)
      this.give('crystal', 3); this.give('iron_plate', 4)
      this.giveWeapon('전설'); this.giveWeapon('영웅')
      if (r() < 0.4) this.give('g_plate')
    } else if (k === 'behemoth') {
      this.giveGold(2400)
      this.give('iron_plate', 6)
      this.giveWeapon('전설'); this.giveWeapon('영웅'); this.giveWeapon('영웅')
    } else if (k === 'captain') {
      this.giveGold(900)
      this.give('iron_plate', 4)
      this.giveWeapon('영웅'); this.giveWeapon('영웅')
      if (r() < 0.45) this.giveWeapon('전설')
    } else if (k === 'guardian') {
      this.giveGold(450)
      this.give('iron_plate', 3)
      this.giveWeapon('영웅'); this.giveWeapon('영웅')
      if (r() < 0.35) this.giveWeapon('전설')
    } else {
      this.giveGold(150)
      this.give('iron_plate', 2)
      if (r() < 0.5) this.give('g_chain')
      this.giveWeapon('영웅')
      this.giveWeapon('희귀')
    }
  }

  private riftMatch(target: string | undefined, e: Enemy) {
    const P = target === 'rift1' ? PLACES.rift1 : target === 'rift2' ? PLACES.rift2 : target === 'rift3' ? PLACES.rift3 : target === 'siege' ? PLACES.fort
      : target === 'seal1' ? PLACES.seal1 : target === 'seal2' ? PLACES.seal2 : target === 'seal3' ? PLACES.seal3 : target === 'gate' ? PLACES.gate7 : null
    return !!P && !e.isBoss && e.def.kind !== 'tendril' && Math.hypot(e.pos.x - P.x, e.pos.z - P.y) < (target === 'siege' || target === 'gate' ? 55 : 40)
  }
  onKill(e: Enemy) {
    const kk = this.save.kills!; kk[e.def.kind] = (kk[e.def.kind] ?? 0) + 1
    if (e.night) this.save.nightKills = (this.save.nightKills ?? 0) + 1
    if (e.moon) this.save.moonKills = (this.save.moonKills ?? 0) + 1
    if (RESEARCH_AT.includes(kk[e.def.kind])) {
      const lv = researchLv(kk[e.def.kind]), nm = CODEX_ENEMIES.find((c) => c.kind === e.def.kind)?.name ?? e.def.name
      this.toast(`사냥 연구 「${nm}」 ${'★'.repeat(lv)}: 이 몬스터에게 주는 피해 +${RESEARCH_BONUS[lv]}%`)
    }
    this.side.onKill(e.def.kind)
    if (e.bounty) this.guilds.onBountyKill(e.bounty)
    this.arenaKill(e)
    this.depth?.onKill(e)
    this.fest?.onKill(e.rank)
    this.extras?.progress('kill')
    if (e.rank === 'elite' || e.rank === 'rare') this.extras?.progress('elite')
    this.events?.onKill((sp) => (sp as { enemy?: unknown }).enemy === e, e.bounty)
    const sx = this.streakKill(e)
    this.player.gainXp(e.def.xp + sx)
    if (e.bounty !== 'hall_boss' && !this.world.inDungeon(e.pos.x)) {
      const nid = nationAt(e.pos.x, e.pos.z).id
      this.rep?.add(nid, e.rank === 'rare' ? 20 : e.rank === 'elite' ? 6 : 1)
      if ((this.rep?.tier(nid) ?? 0) >= 3) this.player.gainXp(Math.round(e.def.xp * 0.1))
    }
    this.drop(e)
    this.fx.number(e.pos.clone().setY(e.pos.y + 2.5 * e.def.scale), `+${e.def.xp + sx} 경험치`, 'info')
    const q = this.quest
    const match = q?.kind === 'kill' && (q.target === e.def.kind || (q.target === 'skel' && (e.def.kind === 'skeleton' || e.def.kind === 'skknight')) || (q.target === 'smug' && (e.def.kind === 'smuggler' || e.def.kind === 'corsair')) || (q.target === 'mask' && (e.def.kind === 'cultist' || e.def.kind === 'wraith')) || (q.target === 'ruin' && (e.def.kind === 'cultist' || e.def.kind === 'wraith' || e.def.kind === 'mutant') && Math.hypot(e.pos.x - PLACES.portal.x, e.pos.z - PLACES.portal.y) < 45) || this.riftMatch(q.target, e) || this.s2Match(q.target, e))
    if (q && match) {
      this.save.questCount++
      if (this.save.questCount === (q.count ?? 1)) {
        if (q.id === 'wolves') this.talk(DIALOG.wolves_done, () => this.advance())
        else if (q.id === 'mutants') this.talk(DIALOG.mutants_done, () => this.advance())
        else if (q.id === 'c2_skel') this.talk(DIALOG.c2_skel_done, () => this.advance())
        else if (q.id === 'c2_yeti') this.talk(DIALOG.c2_yeti_done, () => { this.advance(); this.placeNpcs() })
        else if (q.id === 'c3_camp') this.talk(DIALOG.c3_camp_done, () => this.advance())
        else if (q.id === 'c4_forest') this.talk(DIALOG.c4_forest_done, () => this.advance())
        else if (q.id === 'c4_morg') { this.toast('부단장 모르그를 쓰러뜨렸어요!'); setTimeout(() => this.talk(DIALOG.c4_morg_done, () => { this.advance(); this.world.setAltar(false); this.give('c4_note', 1) }), 1800) }
        else if (q.id === 'c4_hold') this.talk(DIALOG.c4_hold_done, () => { this.advance(); this.wakeColossus(true) })
        else if (q.id === 'c4_colossus') {
          this.toast('변이 거신을 쓰러뜨렸어요!')
          const mk = this.npcs.find((n) => n.id === 'masked')
          const after = () => this.talk(DIALOG.c4_colossus_done, () => {
            const m = this.npcs.find((n) => n.id === 'masked')
            if (m) this.fx.burst(m.pos.clone().setY(m.pos.y + 1.2), 0x8a6aa0, 2)
            this.advance()
            this.give('c4_token', 1)
          })
          setTimeout(() => {
            if (!mk) return after()
            this.cine([{ from: [mk.pos.x + 7, mk.pos.y + 2.5, mk.pos.z + 7], to: [mk.pos.x + 3.5, mk.pos.y + 1.9, mk.pos.z + 4], look: [mk.pos.x, mk.pos.y + 1.6, mk.pos.z], dur: 2.6 }], after)
          }, 1800)
        }
        else if (q.id === 'c8_hunt') this.talk(DIALOG.c8_hunt_done, () => this.advance2())
        else if (q.id === 'c8_guard') this.talk(DIALOG.c8_guard_done, () => this.advance2())
        else if (q.id === 'c8_boss') {
          this.toast('얼어붙은 거인 이미르를 쓰러뜨렸어요!')
          setTimeout(() => this.talk(DIALOG.c8_boss_done, () => { this.give('crystal_north', 1); this.advance2(); this.placeNpcs() }), 1800)
        }
        else if (q.id === 'c9_raid') this.talk(DIALOG.c9_raid_done, () => this.advance2())
        else if (q.id === 'c9_guard') this.talk(DIALOG.c9_guard_done, () => this.advance2())
        else if (q.id === 'c9_boss') {
          this.toast('모래 군주 사르칸을 쓰러뜨렸어요!')
          setTimeout(() => this.talk(DIALOG.c9_boss_done, () => { this.give('crystal_west', 1); this.advance2(); this.placeNpcs() }), 1800)
        }
        else if (q.id === 'c6_rift1') { this.closeRift(0); this.talk(DIALOG.c6_rift1_done, () => { this.give('c6_spike', 1); this.advance() }) }
        else if (q.id === 'c6_rift2') { this.closeRift(1); this.talk(DIALOG.c6_rift2_done, () => this.advance()) }
        else if (q.id === 'c6_rift3') this.talk(DIALOG.c6_rift3_done, () => { this.advance(); this.startSiege(true) })
        else if (q.id === 'c6_siege') this.talk(DIALOG.c6_siege_done, () => { this.advance(); this.wakeGrom(true) })
        else if (q.id === 'c6_boss') {
          this.toast('요새를 삼키는 자 그롬을 쓰러뜨렸어요!')
          for (let i = 0; i < 3; i++) this.world.setRift(i, false)
          setTimeout(() => this.talk(DIALOG.c6_boss_done, () => { this.advance(); this.placeNpcs() }), 1800)
        }
        else if (q.id === 'c7_seal1') { this.sealDone(0); this.talk(DIALOG.c7_seal1_done, () => { this.advance(); this.openSeal(1, true) }) }
        else if (q.id === 'c7_seal2') { this.sealDone(1); this.talk(DIALOG.c7_seal2_done, () => { this.give('c7_shard', 1); this.advance(); this.placeNpcs() }) }
        else if (q.id === 'c7_seal3') { this.sealDone(2); this.talk(DIALOG.c7_seal3_done, () => this.advance()) }
        else if (q.id === 'c7_horde') this.talk(DIALOG.c7_horde_done, () => { this.advance(); this.wakeDevourer(true) })
        else if (q.id === 'c7_boss') {
          this.toast('문을 지키는 탐식자를 쓰러뜨렸어요!')
          this.clearRiftSpawns(); this.enemies.removeSpawnsOf('tendril')
          setTimeout(() => this.orbanTaken(), 1800)
        }
        else if (q.id === 'c5_spar') { this.toast('대련에서 이겼어요!'); setTimeout(() => { this.advance(); this.talk(DIALOG.c5_spar_done) }, 1400) }
        else if (q.id === 'c5_bandits') { this.advance(); this.wakeChief(true) }
        else if (q.id === 'c5_chief') { this.toast('흑풍채 두목 흑랑을 쓰러뜨렸어요!'); setTimeout(() => this.talk(DIALOG.c5_chief_done, () => this.advance()), 1800) }
        else if (q.id === 'c5_night') setTimeout(() => this.talk(DIALOG.c5_night_done, () => { this.enemies.removeSpawnsOf('assassin'); this.advance() }), 1200)
        else if (q.id === 'c3_captain') { this.toast('검은 돛 선장 바르바로사를 쓰러뜨렸어요!'); setTimeout(() => this.talk(DIALOG.c3_captain_done, () => this.advance()), 1800) }
        else if (q.id === 'c2_guard') { this.world.setSeal(false); this.toast('고대 용 유적의 수호자를 쓰러뜨렸어요!'); setTimeout(() => this.talk(DIALOG.c2_guard_done, () => this.advance()), 1800) }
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
    this.placeNpcs()
    this.persist()
  }

  questMarker(): THREE.Vector2 | null {
    const rt = this.race?.target()
    if (rt) return new THREE.Vector2(rt.x, rt.z)
    const q = this.quest
    if (!q) return null
    if (q.id === 'boss') return this.world.inDungeon(this.player.pos.x) ? null : PLACES.den.clone()
    if (q.id === 'c2_runes') return null // 선돌은 직접 찾아요 (큰 지도에 표시돼요)
    if (q.marker) {
      if (this.world.inDungeon(this.player.pos.x)) return null
      return new THREE.Vector2(q.marker[0], q.marker[1])
    }
    return null
  }

  talk(lines: string[], done?: () => void) {
    this.dialogOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    dialogBox(lines, () => {
      this.dialogOpen = false
      this.talkLock = 0.35 // 대화가 끝난 직후 F가 바로 다시 말을 걸지 않게
      done?.()
    })
  }

  private talkTo(npc: Npc) {
    ;(this.save.flags ??= {})['met_' + npc.id] = true
    npc.avatar.root.rotation.y = Math.atan2(this.player.pos.x - npc.pos.x, this.player.pos.z - npc.pos.z)
    const q = this.quest
    if (!this.affBypass && this.aff?.has(npc.id) && !(q?.kind === 'talk' && q.target === npc.id)) {
      return this.aff.menu(npc.id, () => { this.affBypass = true; try { this.talkTo(npc) } finally { this.affBypass = false } })
    }
    if (npc.id === 'orban') {
      const hr = this.hour()
      if (hr >= 2 && hr < 4 && !this.save.eggs?.includes('e_owl') && !this.dialogOpen) {
        return this.talk(['오르반: 쿨... 음냐... 발크레스트... 그 문은 열지 말라니까...', '오르반: ...응? 아, 자네로군. 이 시간에 뭘 하나. 늙은이 잠꼬대는 못 들은 걸로 하게.'], () => this.findEgg('e_owl'))
      }
      if (q?.id === 'arrive') return this.talk(DIALOG.arrive, () => { this.advance(); this.hint('compass', '목표 방향은 나침반과 미니맵의 ◆ 표시예요. 자동 이동은 없으니 직접 찾아가 보세요') })
      if (q?.id === 'wolves_report') return this.talk(DIALOG.wolves_report, () => this.advance())
      if (q?.id === 'report') return this.talk(DIALOG.report, () => this.advance())
      if (q?.id === 'end') return this.talk(DIALOG.end, () => {
        this.advance(); this.ended = true
        this.hud.banner('1장 「첫 번째 문」', '완료')
        if (!this.save.mounts!.includes('horse')) { this.save.mounts!.push('horse'); this.save.mount ??= 'horse'; this.hud.log('오르반에게 갈색 말을 받았어요. G 키로 타고 내려요.', 'sys') }
        // 숨 돌릴 틈을 조금 두고 2장이 시작돼요
        setTimeout(() => { if (this.quest?.id === 'c2_letter' && !this.dialogOpen) { this.hud.banner('2장 「기사의 맹세」', '국경에서 온 편지'); this.talkTo(npc) } }, 4200)
      })
      if (q?.id === 'c2_letter') return this.talk(DIALOG.c2_letter, () => this.advance())
      if (q?.id === 'c3_rumor') return this.talk(DIALOG.c3_rumor, () => this.advance())
      if (q?.id === 'c4_orban') return this.talk(DIALOG.c4_orban, () => this.advance())
      if (q?.id === 'c7_call') return this.talk(DIALOG.c7_call, () => { this.advance(); this.toast('새 목표: 교역 도시 북쪽 고원의 연합 야영지') })
      if (q?.id === 'c4_end') return this.talk(DIALOG.c4_end, () => {
        this.advance()
        this.hud.banner('4장 「가면 쓴 손님」', '완료 · 서쪽 이야기 끝')
        this.giveGold(1500)
        this.giveWeapon('전설', undefined, '오르반의 선물:')
        setTimeout(() => { this.hud.banner('5장 「청하성의 그림자」', '동쪽 제국으로'); this.toast('새 목표: 동쪽 큰길을 따라 제국 국경 관문으로 가기') }, 4200)
      })
      if (this.side.talk('orban')) return
      return this.talk(DIALOG.orban_idle)
    }
    if (npc.id === 'leona') {
      if (q?.id === 'watch') return this.talk(DIALOG.watch, () => this.advance())
      if (q?.id === 'c2_hazel') return this.talk(DIALOG.c2_hazel, () => this.advance())
      if (q?.id === 'c2_back') return this.talk(DIALOG.c2_back, () => this.advance())
      if (q?.id === 'c4_leona') return this.talk(DIALOG.c4_leona, () => this.advance())
      if (q?.id === 'c7_end') return this.talk(DIALOG.c7_end, () => {
        this.advance()
        this.hud.banner('7장 「닫히지 않는 문」', '완료 · 시즌 1 끝')
        this.giveGold(6000)
        this.giveWeapon('전설', undefined, '오르반이 남긴 검:')
        this.give('orban_note', 1)
        // 숨 돌릴 틈을 두고 시즌 2가 시작돼요
        setTimeout(() => { this.hud.banner('시즌 2 「달아오르는 국경」', '8장 「얼어붙은 결정」'); this.placeNpcs() }, 4200)
      })
      if (q?.id === 'c8_leona') return this.talk(DIALOG.c8_leona, () => { this.advance(); this.placeNpcs() })
      if (q?.id === 'c6_quarrel') return this.talk(DIALOG.c6_quarrel, () => { this.advance(); this.placeNpcs(); this.openRift(1, true) })
      if (q?.id === 'c4_after') return this.talk(DIALOG.c4_after, () => { this.advance(); this.placeNpcs() })
      if (q?.id === 'c2_oath') return this.talk(DIALOG.c2_oath, () => {
        this.advance()
        this.hud.banner('2장 「기사의 맹세」', '완료')
        this.giveGold(500)
        this.giveWeapon('영웅', undefined, '레오나의 선물:')
        // 잠시 뒤 3장이 시작돼요
        setTimeout(() => { if (this.quest?.id === 'c3_rumor' && !this.dialogOpen) { this.hud.banner('3장 「검은 돛」', '항구에 드리운 그림자'); this.toast('새 목표: 교역 도시 광장의 오르반 찾아가기') } }, 4200)
      })
      if (this.side.talk('leona')) return
      return this.talk(DIALOG.leona_idle)
    }
    if (npc.id === 'felix') {
      if (q?.id === 'c2_felix') return this.talk(DIALOG.c2_felix, () => { this.advance(); this.hint('runes', '선돌은 큰 지도(M)에 돌 모양으로 표시돼요. 나침반에는 나오지 않으니 직접 찾아가 보세요') })
      if (q?.id === 'c4_felix') return this.talk(DIALOG.c4_felix, () => this.advance())
      if (q?.id === 'c8_note') return this.talk(DIALOG.c8_note, () => { this.advance(); this.hint('north', '북방 설원은 아주 멀어요. 말(G)이나 길목의 이정석 빠른 이동을 쓰세요. 추우니 몸조심!') })
      if (this.side.talk('felix')) return
      return this.talk(DIALOG.felix_idle)
    }
    if (npc.id === 'sylvia') {
      if (q?.id === 'c4_sylvia') return this.talk(DIALOG.c4_sylvia, () => { this.advance(); this.placeNpcs() })
      if (q?.id === 'c7_mask') return this.talk(DIALOG.c7_mask, () => { this.advance(); this.openSeal(2, true) })
      if (q?.id === 'c6_sylvia') return this.talk(DIALOG.c6_sylvia, () => { this.advance(); this.placeNpcs(); this.openRift(2, true) })
      if (this.side.talk('sylvia')) return
      return this.talk(DIALOG.sylvia_idle)
    }
    if (npc.id === 'yeon') {
      if (q?.id === 'c5_end') return this.talk(DIALOG.c5_end, () => {
        this.advance()
        this.hud.banner('5장 「청하성의 그림자」', '완료')
        this.giveGold(1800)
        this.giveWeapon('전설', undefined, '연무진의 선물:')
        setTimeout(() => { this.hud.banner('6장 「국경의 불씨」', '두 나라 사이에서'); this.toast('새 목표: 언덕 정자의 청운자 찾아가기') }, 4200)
      })
      if (q?.id === 'c6_end') return this.talk(DIALOG.c6_end, () => {
        this.advance()
        this.hud.banner('6장 「국경의 불씨」', '완료')
        this.giveGold(3000)
        this.giveWeapon('전설', undefined, '레오나와 연무진의 선물:')
        setTimeout(() => { this.hud.banner('7장 「닫히지 않는 문」', '시즌 1 마지막 장'); this.toast('새 목표: 교역 도시의 오르반 찾아가기') }, 4200)
      })
      if (this.side.talk('yeon')) return
      return this.talk(DIALOG.yeon_idle)
    }
    if (npc.id === 'baek') {
      if (q?.id === 'c5_baek') return this.talk(DIALOG.c5_baek, () => this.advance())
      if (this.side.talk('baek')) return
      return this.talk(DIALOG.baek_idle)
    }
    if (npc.id === 'cheong') {
      if (q?.id === 'c5_cheong') return this.talk(DIALOG.c5_cheong, () => { this.advance(); this.startNight() })
      if (q?.id === 'c6_call') return this.talk(DIALOG.c6_call, () => this.advance())
      if (this.side.talk('cheong')) return
      return this.talk(DIALOG.cheong_idle)
    }
    if (npc.id === 'arena') return this.arenaTalk()
    if (npc.id === 'fest') return this.fest.talk()
    if (npc.id === 'race') return this.race.talk()
    if (npc.id === 'wander') return this.wander.talk()
    if (npc.id === 'cards') return this.cards.talk('루크')
    if (npc.id === 'depth') return this.save.quest <= QI('boss') ? this.talk(['세라: 균열은 위험해요. 사냥꾼의 굴 우두머리를 쓰러뜨린 모험가만 들여보내요.']) : this.depth.talk('세라')
    if (npc.id === 'harald') {
      if (q?.id === 'c8_harald') return this.talk(DIALOG.c8_harald, () => this.advance2())
      if (q?.id === 'c8_harald2') return this.talk(DIALOG.c8_harald2, () => { this.advance2(); this.placeNpcs() })
      if (q?.id === 'c8_end') return this.talk(DIALOG.c8_end, () => {
        this.advance2(); this.placeNpcs()
        this.hud.banner('8장 「얼어붙은 결정」', '완료')
        this.giveGold(7000)
        this.giveWeapon('영웅', undefined, '스칼드의')
        setTimeout(() => this.hud.banner('9장 「모래 속의 결정」', '제국의 조사관'), 4200)
      })
      return this.talk(DIALOG.harald_idle)
    }
    if (npc.id === 'soha') {
      if (q?.id === 'c9_soha') return this.talk(DIALOG.c9_soha, () => { this.advance2(); this.hint('desert', '사막 왕국은 대륙 서쪽 끝이에요. 아이언게이트 요새를 지나 장벽 고개를 넘으세요') })
      return this.talk(DIALOG.soha_idle)
    }
    if (npc.id === 'nadia') {
      if (q?.id === 'c9_nadia') return this.talk(DIALOG.c9_nadia, () => this.advance2())
      if (q?.id === 'c9_nadia2') return this.talk(DIALOG.c9_nadia2, () => { this.advance2(); this.placeNpcs() })
      if (q?.id === 'c9_end') return this.talk(DIALOG.c9_end, () => {
        this.advance2(); this.placeNpcs(); this.ended = true
        this.hud.banner('9장 「모래 속의 결정」', '완료 · 시즌 2 끝')
        this.giveGold(9000)
        this.giveWeapon('전설', undefined, '모래 군주의')
        this.give('nadia_map', 1)
        setTimeout(() => this.toast('시즌 2를 끝냈어요! 시즌 3 「바다 밑과 구름 위」는 다음 업데이트에서 이어져요.'), 4200)
      })
      return this.talk(DIALOG.nadia_idle)
    }
    if (npc.id === 'masked') return this.talk(DIALOG.masked_idle)
    if (npc.id === 'bram') {
      if (q?.id === 'c3_bram') return this.talk(DIALOG.c3_bram, () => { this.advance(); CRATE_SPOTS.forEach((_, i) => this.world.setCrate(i, 1)); this.hint('crate', '보랏빛이 새는 상자 앞에서 상호작용(E)으로 살펴볼 수 있어요') })
      if (q?.id === 'c3_end') return this.talk(DIALOG.c3_end, () => {
        this.advance()
        this.hud.banner('3장 「검은 돛」', '완료')
        this.giveGold(800)
        this.giveWeapon('영웅', undefined, '브람의 선물:')
        setTimeout(() => { if (this.quest?.id === 'c4_orban' && !this.dialogOpen) { this.hud.banner('4장 「가면 쓴 손님」', '사라진 문돌'); this.toast('새 목표: 교역 도시 광장의 오르반 찾아가기') } }, 4200)
      })
      if (this.side.talk('bram')) return
      return this.talk(DIALOG.bram_idle)
    }
    if (npc.id === 'gordon') {
      if (q?.id === 'c3_gordon') return this.talk(DIALOG.c3_gordon, () => this.advance())
      if (this.side.talk('gordon')) return
      return this.talk(DIALOG.gordon_idle)
    }
    if (npc.id === 'mentor') return this.talk([`교관 가렌: 전직은 내가 시켜 주는 게 아니야. 길마다 스승이 따로 있지.`, ...masterGuide(this.save)], () => this.openPanel('adv'))
    if (npc.id === 'merchant') {
      const tn = this.save.talkN ??= {}
      tn.merchant = (tn.merchant ?? 0) + 1
      if (tn.merchant >= 30 && !this.save.eggs?.includes('e_regular')) return this.talk([`상인: ${this.save.name} 님! 이제 얼굴만 봐도 알겠네요. 오늘도 오셨군요, 우리 단골!`, '상인: 단골에게만 하는 얘긴데... 사실 저도 이 도시에 온 지 한 달밖에 안 됐어요. 쉿!'], () => this.findEgg('e_regular'))
      if (!this.save.flags?.merchantGift) {
        return this.talk(DIALOG.merchant, () => { this.save.potions = Math.min(20, this.save.potions + 3); (this.save.flags ??= {}).merchantGift = true; this.persist(); this.shopStock = undefined; this.openPanel('shop', true) })
      }
      this.shopStock = undefined; return this.openPanel('shop', true)
    }
  }

  // ───── 투기장: 지하 굴을 빌려 무리를 차례로 막아내요 ─────
  arena: { wave: number; spawns: unknown[]; left: number; ret: THREE.Vector3; t: number } | null = null
  private arenaTalk() {
    const s = this.save, best = s.arenaBest ?? 0
    if (s.quest <= QI('boss')) return this.talk(['볼크: 투기장? 아직은 이르다. 우선 사냥꾼의 굴 우두머리부터 쓰러뜨리고 와라.'])
    this.talk([`볼크: 지하 투기장에 온 걸 환영한다. 무리가 차례로 몰려온다. 쓰러질 때까지 버텨 봐라.`, `볼크: 다섯 판마다 강한 놈이 나온다. 지금까지 네 최고 기록은 ${best}판이다.`], () => {
      this.fade(() => this.arenaStart())
    })
  }
  private arenaStart() {
    const p = this.player
    this.arena = { wave: 0, spawns: [], left: 0, ret: p.pos.clone(), t: 0 }
    p.pos.set(DUNGEON.x, 0, DUNGEON.z + DUNGEON.r - 14); p.camYaw = 0; p.yaw = Math.PI
    this.world.setExit(true)
    this.setZoneLook()
    this.hud.banner('투기장', '굴 밖으로 나가면 도전이 끝나요')
    this.arenaWave()
  }
  private arenaWave() {
    const a = this.arena!
    a.wave++
    const lv = Math.max(5, this.save.level) + Math.floor(a.wave / 2)
    const pool: EnemyKind[][] = [['wolf', 'wolf', 'wolf'], ['bandit', 'bandit', 'crossbowman'], ['skeleton', 'skknight', 'skmage'], ['raider', 'berserker', 'crossbowman'], ['fiend', 'mutant', 'mutant'], ['darkknight', 'warlock', 'cultist'], ['toadman', 'toadman', 'sporeking']]
    let kinds = pool[(a.wave - 1) % pool.length].slice()
    if (a.wave > 3) kinds.push(...pool[(a.wave + 2) % pool.length].slice(0, Math.min(3, Math.floor(a.wave / 3))))
    if (a.wave % 5 === 0) kinds = [(['golem', 'greatknight', 'drake', 'yeti', 'orcbrute'] as EnemyKind[])[(a.wave / 5 - 1) % 5], ...kinds.slice(0, 2)]
    kinds.forEach((k, i) => {
      const ang = (i / kinds.length) * Math.PI * 2, d = 12
      if (a.wave % 5 === 0 && i === 0) a.spawns.push(this.enemies.addNamed(k, DUNGEON.x, DUNGEON.z - 8, lv + 2, { id: 'arena_champ', name: `투기장의 강자 (${a.wave}판)`, hp: 4 + a.wave * 0.3, atk: 1.3 }))
      else a.spawns.push(this.enemies.addSpawn(k, DUNGEON.x + Math.cos(ang) * d, DUNGEON.z - 4 + Math.sin(ang) * d, false, lv))
    })
    a.left = kinds.length
    this.toast(`${a.wave}판 시작! (${kinds.length}마리)`)
  }
  private arenaKill(e: { def: { kind: EnemyKind } }) {
    const a = this.arena
    if (!a || !a.spawns.some((sp) => (sp as { enemy?: unknown }).enemy === e)) return
    if (--a.left > 0) return
    const gold = 60 + a.wave * 45
    this.giveGold(gold)
    if (a.wave % 5 === 0) { this.giveWeapon(a.wave >= 15 ? '전설' : '영웅'); this.give('mutant_shard', 3) }
    this.extras.progress('arena', a.wave)
    if (a.wave > (this.save.arenaBest ?? 0)) { this.save.arenaBest = a.wave; this.toast(`새 기록! ${a.wave}판`) }
    for (const sp of a.spawns) this.enemies.removeSpawn(sp)
    a.spawns = []
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.25)
    this.persist()
    a.t = 3.5
  }
  private arenaEnd(msg: string) {
    const a = this.arena
    if (!a) return
    for (const sp of a.spawns) this.enemies.removeSpawn(sp)
    this.arena = null
    this.player.pos.copy(a.ret); this.player.pos.y = this.world.groundAt(a.ret.x, a.ret.z)
    this.setZoneLook()
    this.hud.banner('투기장', `${msg} · 기록 ${a.wave - (msg === '쓰러졌어요' ? 1 : 0)}판 · 최고 ${this.save.arenaBest ?? 0}판`)
  }
  private arenaTick(dt: number) {
    const a = this.arena
    if (!a) return
    if (!this.world.inDungeon(this.player.pos.x) && !this.player.dead) { for (const sp of a.spawns) this.enemies.removeSpawn(sp); this.arena = null; return }
    if (a.t > 0) { a.t -= dt; if (a.t <= 0) this.arenaWave() }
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
    if (this.arena) return this.arenaEnd('도전을 마쳤어요')
    this.player.pos.copy(DEN_OUTSIDE)
    this.player.pos.y = this.world.groundAt(DEN_OUTSIDE.x, DEN_OUTSIDE.z)
    this.player.camYaw = Math.atan2(DEN_OUTSIDE.x - PLACES.den.x, DEN_OUTSIDE.z - PLACES.den.y)
    this.enemies.removeSpawnsOf('boss')
    this.setZoneLook()
  }

  // ───── 들어갈 수 있는 동굴 ─────
  private caveSpawns: unknown[] = []
  private enterCave(c: CaveLayout, fromOutside: boolean) {
    const p = this.player
    if (fromOutside) { p.pos.copy(c.spawn); p.camYaw = 0; p.yaw = Math.PI }
    for (const s of this.caveSpawns) this.enemies.removeSpawn(s)
    this.caveSpawns = []
    const L = CAVE_LOOK[c.def.theme], n = c.rooms.length - 2
    c.rooms.forEach((room, k) => {
      if (k === 0) return
      const group = L.foes[k % L.foes.length]
      group.forEach((kind, j) => { const a = j * 2.3 + k; this.caveSpawns.push(this.enemies.addSpawn(kind, room.x + Math.cos(a) * room.r * 0.4, room.z + Math.sin(a) * room.r * 0.4, true, c.level, 90)) })
      if (k === n) this.caveSpawns.push(this.enemies.addSpawn(L.boss, room.x, room.z, true, c.level + 3, 600))
    })
    this.setZoneLook()
    this.renderer.hemi.color.set(L.light)
    this.renderer.hemi.groundColor.set(new THREE.Color(L.floor).multiplyScalar(0.6))
    this.hud.banner(c.def.name, c.def.desc)
    this.onZone(c.def.name)
  }
  private leaveCave(c: CaveLayout) {
    for (const s of this.caveSpawns) this.enemies.removeSpawn(s)
    this.caveSpawns = []
    const d = caveDoor(c.def)
    this.player.pos.set(d.x, this.world.groundAt(d.x, d.z), d.z)
    this.player.camYaw = d.face
    this.player.yaw = d.face
    this.setZoneLook()
  }
  private openCaveChest(c: CaveLayout) {
    ;(this.save.caveDay ??= {})[c.def.id] = new Date().toDateString()
    this.giveGold(120 + c.level * 10)
    this.give('cave_gem', 1 + (Math.random() < 0.4 ? 1 : 0), '상자에서:')
    if (Math.random() < 0.5) this.give('mutant_shard', 2, '상자에서:')
    const roll = Math.random()
    if (roll < 0.08) this.giveWeapon('영웅', undefined, '상자에서:')
    else if (roll < 0.38) this.giveWeapon('희귀', undefined, '상자에서:')
    this.fx.ring(c.chest.clone().setY(0.5), 0xffd76a, 4, 0.8)
    this.persist()
  }

  private fade(fn: () => void) { inkTransition(fn) }

  zoneInfo(): { name: string; sub: string } {
    const p = this.player.pos
    if (this.sys?.inHome) return { name: '내 집', sub: `${this.save.name}의 보금자리` }
    const cv = caveAt(p.x)
    if (cv) return { name: cv.def.name, sub: cv.def.desc }
    if (this.world.inDungeon(p.x) && this.arena) return { name: '지하 투기장', sub: `${this.arena.wave}판 · 최고 기록 ${this.save.arenaBest ?? 0}판` }
    if (this.world.inDungeon(p.x)) return { name: '철갑 짐승의 굴', sub: '변이의 숨결이 고인 곳' }
    if (Math.hypot(p.x, p.z) < WALL_R + 2) {
      if (p.z > 54) return { name: '교역 도시 · 항구', sub: '배와 짐과 소문이 모이는 부두' }
      if (Math.hypot(p.x, p.z) < 22) return { name: '교역 도시 · 중앙 광장', sub: '두 나라의 길이 만나는 곳' }
      if (p.x < -40 && p.z > 0) return { name: '교역 도시 · 서문 시장', sub: '없는 게 없는 장터' }
      if (p.z > 36) return { name: '교역 도시 · 창고 거리', sub: '항구로 드나드는 짐들이 쌓이는 곳' }
      if (p.x > 40 && p.z < -40) return { name: '교역 도시 · 물빛 공원', sub: '연못가에 바람이 머무는 곳' }
      return { name: '교역 도시', sub: '두 나라의 길이 만나는 곳' }
    }
    const near = (v: THREE.Vector2, r: number) => Math.hypot(p.x - v.x, p.z - v.y) < r
    if (near(PLACES.portal, 26)) return { name: '고대 유적', sub: '첫 번째 문이 열린 자리' }
    if (near(PLACES.bgate, 18)) return { name: '왕국 국경 관문', sub: '여기부터 서쪽 왕국 땅' }
    if (near(PLACES.watch, 24)) return { name: '기사단 초소', sub: '서쪽 왕국 기사단의 천막' }
    if (near(PLACES.border, 45)) return { name: '국경 마을 하젤', sub: '서쪽 왕국의 동쪽 끝자락' }
    if (near(PLACES.dragon, 48)) return { name: '용의 무덤', sub: '봉인된 고대 용 유적' }
    if (near(PLACES.grave, 26)) return { name: '옛 전장 묘지', sub: '20년 전 쓰러진 병사들이 잠든 곳' }
    if (near(PLACES.yeti, 42)) return { name: '북쪽 구릉', sub: '찬 바람이 내려오는 언덕' }
    const tv = this.travel?.zone(p)
    if (tv) return tv
    const tz = townZone(p, this.save)
    if (tz) return tz
    if (Math.hypot(p.x - PLACES.altar.x, p.z - PLACES.altar.y) < 16) return { name: '고요한 숲 · 가면의 제단', sub: '선돌이 둘러선 검은 비석' }
    if (near(PLACES.den, 30)) return { name: '바위 굴 입구', sub: '짐승의 발자국이 끊긴 곳' }
    if (near(PLACES.cove, 30)) return { name: '검은 돛 은신처', sub: '절벽 아래 옛 해적 소굴' }
    if (near(PLACES.camp, 22)) return { name: '밀수꾼 야영지', sub: '해안에 몰래 친 천막들' }
    if (near(PLACES.hut, 16)) return { name: '어부 오두막', sub: '서쪽 해안의 작은 집' }
    if (seaD(p.x, p.z) > -24) return { name: '남쪽 해안', sub: '파도 소리가 들리는 모래밭' }
    if (near(PLACES.forest, 75)) return { name: '고요한 숲', sub: '북문 밖 깊은 숲' }
    if (near(PLACES.wolves, 60)) return { name: '늑대 언덕', sub: '서쪽 들판 남쪽' }
    const C5 = PLACES.cheongha
    if (Math.abs(p.x - C5.x) < 56 && Math.abs(p.z - C5.y) < 46) {
      if (Math.hypot(p.x - C5.x, p.z - C5.y) < 16) return { name: '청하성 · 향로 광장', sub: '홍등 아래 사람들이 모이는 곳' }
      if (p.x < C5.x - 8 && p.z < C5.y - 16) return { name: '청하성 · 관아', sub: '국경을 다스리는 관청' }
      if (p.z < C5.y - 20) return { name: '청하성 · 오층탑', sub: '도시를 굽어보는 탑과 연못' }
      if (p.x > C5.x + 10 && p.z > C5.y + 8) return { name: '청하성 · 운래 객잔', sub: '구름처럼 손님이 오가는 객잔' }
      return { name: '청하성', sub: '동쪽 제국의 국경 도시' }
    }
    if (near(PLACES.egate, 22)) return { name: '동쪽 제국 관문', sub: '붉은 문이 지키는 국경' }
    if (near(PLACES.bandit, 30)) return { name: '흑풍채', sub: '검은 바람의 산적 소굴' }
    if (near(PLACES.cpav, 14)) return { name: '청운 정자', sub: '언덕 위 늙은 도사의 쉼터' }
    if (p.x > EMPIRE_X - 8) return { name: '동쪽 제국 · 국경', sub: '붉은 기둥의 나라, 무림의 땅' }
    if (p.x > WALL_R) return p.z < -60 ? { name: '동쪽 구릉', sub: '풍차 언덕으로 가는 길' } : p.z > 60 ? { name: '동쪽 해안', sub: '작은 포구가 있는 바닷가' } : { name: '동쪽 큰길', sub: '동쪽 제국으로 가는 길' }
    if (p.z < -110) return { name: '북쪽 구릉', sub: '숲과 들 사이' }
    return { name: '서쪽 들판', sub: '교역 도시의 땅. 서쪽 큰길을 따라 한참 가면 왕국 관문이 나와요' }
  }
  zoneName() { return this.zoneInfo().name }
  onZone(name: string) {
    const z = this.save.zones!
    if (!z.includes(name) && name !== '내 집') z.push(name)
  }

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
      fog.near = 80
      r.hemi.groundColor.set(0x5b6b45)
      this.applyDaylight(true)
      document.documentElement.style.setProperty('--accent', '#e8c77a')
      document.documentElement.style.setProperty('--line', 'rgba(232,199,122,.45)')
    }
  }

  // ───── 상호작용 ─────
  private interactTarget(): { text: string; run: () => void } | null {
    const p = this.player.pos
    if (this.sys.inHome) {
      if (this.sys.editing) return null
      if (Math.abs(p.x - HOME.x) < 3 && p.z > 3) return { text: '집 밖으로 나가기', run: () => this.fade(() => this.sys.leaveHome()) }
      return null
    }
    for (let i = 0; i < RUNE_STONES.length; i++) {
      const r = RUNE_STONES[i]
      if (Math.hypot(p.x - r.x, p.z - r.y) < 3.4 && !this.world.runes[i]?.on) {
        if (this.quest?.id !== 'c2_runes') return { text: '낡은 선돌 (희미한 룬이 새겨져 있어요)', run: () => {} }
        return { text: '선돌에 손 대기', run: () => this.wakeRune(i) }
      }
    }
    if (this.quest?.id === 'c3_crates') for (let i = 0; i < CRATE_SPOTS.length; i++) {
      const c = CRATE_SPOTS[i]
      if (!this.save.flags?.['crate' + i] && Math.hypot(p.x - c.x, p.z - c.z) < 2.8) return { text: '빛나는 상자 살펴보기', run: () => this.openCrate(i) }
    }
    // 가장 가까운 대상 하나를 골라요 (사람이 몰려 있어도 게시판·집 문을 쓸 수 있게)
    type Cand = { d: number; text: string; run: () => void }
    const cands: Cand[] = []
    for (const n of this.npcs) {
      if ((n as Npc & { hidden?: boolean }).hidden) continue
      const d = n.pos.distanceTo(p)
      if (d < 4) cands.push({ d: d - 0.5, text: `${n.name}과(와) 대화`, run: () => this.talkTo(n) })
    }
    // 조각배: 바닷가에서 띄우고, 뭍에 닿으면 내려요
    if (this.player.boat) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, lx = p.x + Math.sin(a) * 3.5, lz = p.z + Math.cos(a) * 3.5
        if (this.world.groundAt(lx, lz) > WATER_Y + 0.15) { cands.push({ d: 0, text: '배에서 내리기', run: () => this.leaveBoat(lx, lz) }); break }
      }
    } else if (!this.player.ride && this.world.groundAt(p.x, p.z) > WATER_Y - 0.3) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, sx = p.x + Math.sin(a) * 4, sz = p.z + Math.cos(a) * 4
        if (this.world.groundAt(sx, sz) < WATER_Y - 0.9) { cands.push({ d: 2.5, text: '조각배 띄우기 (바다로 나가기)', run: () => this.boardBoat(sx, sz, a) }); break }
      }
    }
    const tr = this.guilds.tradeCandidate(p.x, p.z)
    if (tr) cands.push({ d: 1.5, ...tr })
    const ri = this.realm?.interact(p)
    if (ri) cands.push({ d: 1, ...ri })
    const tv = this.travel?.interact(p)
    const dg = this.extras?.dig(); if (dg) cands.push({ d: 0.5, ...dg })
    const fs = this.gathering?.shore(); if (fs) cands.push({ d: 3, ...fs })
    if (tv) cands.push(tv)
    const w = this.folk.near(p, 3.2)
    if (w) {
      const d = w.pos.distanceTo(p)
      if (w.role === 'guildclerk') cands.push({ d, text: `${w.name}에게 말 걸기 (모험가 길드)`, run: () => { this.folk.face(w, p); this.guilds.talkReceptionist(w.name) } })
      else if (w.role === 'merchantguild') cands.push({ d, text: `${w.name}에게 말 걸기 (상인 길드)`, run: () => { this.folk.face(w, p); this.guilds.talkMerchant(w.name) } })
      else if (w.role === 'smith') cands.push({ d, text: `${w.name}에게 말 걸기 (가게 · 무기 강화)`, run: () => { this.folk.face(w, p); if (this.side.talk(w.name)) return; this.guilds.choose(w.name, '무엇을 할까요?', [{ label: '물건 보기', run: () => { this.shopStock = SHOPS.smith; this.openPanel('shop', true) } }, { label: '무기 강화', sub: '숫돌과 금화로 +10까지', run: () => this.extras.smithMenu(w.name) }]) } })
      else if (SHOPS[w.role ?? '']) cands.push({ d, text: `${w.name}의 가게 (말 걸기 · 물건 보기)`, run: () => { this.folk.face(w, p); if (!this.side.talk(w.name)) this.talk([this.folk.line(w, this.quest?.chapter ?? 2)], () => { this.shopStock = SHOPS[w.role!]; this.openPanel('shop', true) }) } })
      else cands.push({ d, text: `${w.name}에게 말 걸기`, run: () => { this.folk.face(w, p); if (!this.side.talk(w.name)) this.talk([this.folk.line(w, this.quest?.chapter ?? 2)]) } })
    }
    const bd = Math.hypot(p.x - BOARD_AT.x, p.z - BOARD_AT.z)
    if (bd < 3.6) cands.push({ d: bd - 1, text: '의뢰 게시판 보기', run: () => this.side.openBoard() })
    const hd = Math.hypot(p.x - HOME_DOOR.x, p.z - HOME_DOOR.z)
    if (hd < 3) cands.push({ d: hd - 0.5, text: '내 집에 들어가기', run: () => this.fade(() => this.sys.enterHome()) })
    const deer = this.sys.nearDeer()
    if (deer) cands.push({ d: 2, text: '사슴 길들이기 (들풀 3개)', run: () => this.sys.tameDeer(deer) })
    const node = this.sys.nearNode()
    if (node) cands.push({ d: 2.2, text: node.kind === 'herb' ? '약초 캐기' : node.kind === 'ore' ? '광석 캐기' : '낚시하기', run: () => this.sys.gather(node) })
    if (cands.length) { cands.sort((a, b) => a.d - b.d); return cands[0] }
    const inCave = caveAt(p.x)
    if (inCave) {
      if (inCave.def.id === 'depth') return this.depth.interact(p)
      if (Math.hypot(p.x - inCave.exit.x, p.z - inCave.exit.z) < 3.4) return { text: '굴 밖으로 나가기', run: () => this.fade(() => this.leaveCave(inCave)) }
      if (Math.hypot(p.x - inCave.chest.x, p.z - inCave.chest.z) < 2.8) {
        if (this.save.caveDay?.[inCave.def.id] === new Date().toDateString()) return { text: '빈 상자 (내일 다시 채워져요)', run: () => {} }
        return { text: '보물 상자 열기', run: () => this.openCaveChest(inCave) }
      }
      return null
    }
    if (!this.world.inDungeon(p.x)) {
      for (const c of CAVES) if (Math.hypot(p.x - c.x, p.z - c.z) < 6.5) return { text: `${c.name}에 들어가기`, run: () => this.fade(() => this.enterCave(caveAt(40000 + CAVES.indexOf(c) * 900)!, true)) }
      if (Math.hypot(p.x - PLACES.den.x, p.z - PLACES.den.y) < 8) {
        if (this.save.quest >= QI('den')) return { text: '굴로 들어가기', run: () => this.fade(() => this.enterDungeon(true)) }
        return { text: '어두운 굴 (아직은 들어갈 이유가 없어요)', run: () => {} }
      }
    } else if (this.world.exitActive) {
      if (Math.hypot(p.x - DUNGEON_EXIT.x, p.z - DUNGEON_EXIT.z) < 4.5) return { text: '굴 밖으로 나가기', run: () => this.fade(() => this.leaveDungeon()) }
    }
    return null
  }

  private openCrate(i: number) {
    ;(this.save.flags ??= {})['crate' + i] = true
    this.world.setCrate(i, 2)
    this.save.questCount = CRATE_SPOTS.filter((_, k) => this.save.flags?.['crate' + k]).length
    this.give('mutant_shard', 1, '상자에서:')
    if (this.save.questCount >= 3) this.talk(DIALOG.c3_crates_done, () => this.advance())
    else this.talk(DIALOG.c3_crate, () => this.toast(`상자 ${this.save.questCount} / 3`))
    this.persist()
  }

  private wakeRune(i: number) {
    if (this.quest?.id !== 'c2_runes') return
    this.world.setRune(i, true)
    ;(this.save.flags ??= {})['rune' + i] = true
    this.fx.ring(new THREE.Vector3(RUNE_STONES[i].x, this.world.groundAt(RUNE_STONES[i].x, RUNE_STONES[i].y), RUNE_STONES[i].y), 0xffd27a, 6, 0.8)
    this.save.questCount = RUNE_STONES.filter((_, k) => this.save.flags?.['rune' + k]).length
    if (this.save.questCount >= 3) this.talk(DIALOG.c2_runes_done, () => this.advance())
    else this.talk(DIALOG.c2_rune, () => this.toast(`선돌 ${this.save.questCount} / 3`))
    this.persist()
  }

  private checkReach() {
    const q = this.quest
    if (!q || q.kind !== 'reach' || !q.marker || this.dialogOpen || this.cut) return
    const p = this.player.pos
    if (Math.hypot(p.x - q.marker[0], p.z - q.marker[1]) > 10) return
    if (q.id === 'c8_skald') return this.talk(DIALOG.c8_skald, () => { this.advance2(); this.placeNpcs() })
    if (q.id === 'c9_caravan') return this.talk(DIALOG.c9_caravan, () => { this.advance2(); this.placeNpcs() })
    if (q.id === 'c8_rift' || q.id === 'c9_temple') {
      const [x, z] = q.id === 'c8_rift' ? [-900, -7400] : [-9600, -300], y = this.world.groundAt(x, z)
      this.placeNpcs()
      return this.cine([{ from: [x + 14, y + 6, z + 40], to: [x + 6, y + 4, z + 30], look: [x, y + 4, z], dur: 3 }], () => this.talk(DIALOG[q.id], () => this.advance2()))
    }
    if (q.id === 'c5_road') {
      const { x: gx, y: gz } = PLACES.egate, gy = this.world.groundAt(gx, gz)
      return this.talk(DIALOG.c5_road, () => {
        this.world.setEastGate(true, true)
        this.cine([{ from: [gx - 16, gy + 4, gz + 9], to: [gx - 9, gy + 6, gz + 5], look: [gx, gy + 4, gz], dur: 3 }], () => { this.advance(); this.shake(0.3) })
      })
    }
    if (q.id === 'c5_city') {
      const { x: cx, y: cz } = PLACES.cheongha, cy = this.world.groundAt(cx, cz)
      return this.cine([
        { from: [cx - 70, cy + 30, cz + 40], to: [cx - 40, cy + 22, cz + 30], look: [cx, cy + 6, cz - 20], dur: 3.4 },
        { from: [cx - 8, cy + 3, cz + 10], to: [cx + 2, cy + 2.4, cz + 7], look: [cx + 4, cy + 1.6, cz + 2], dur: 2.4 },
      ], () => this.talk(DIALOG.c5_city, () => { this.advance(); this.startSpar() }))
    }
    if (q.id === 'c6_fort') {
      const F = PLACES.fort, fy = this.world.groundAt(F.x, F.y)
      return this.cine([
        { from: [F.x + 40, fy + 26, F.y + 50], to: [F.x + 24, fy + 18, F.y + 40], look: [F.x, fy + 4, F.y], dur: 3.2 },
        { from: [F.x + 9, fy + 2.2, F.y + 8], to: [F.x + 7, fy + 2, F.y + 5], look: [F.x + 5, fy + 1.6, F.y + 3], dur: 2.4 },
      ], () => this.talk(DIALOG.c6_fort, () => { this.advance(); this.openRift(0, true) }))
    }
    if (q.id === 'c7_camp') {
      const G = PLACES.gate7, gy = this.world.groundAt(G.x, G.y), K = PLACES.camp7, ky = this.world.groundAt(K.x, K.y)
      this.world.setGate7(0.12)
      return this.cine([
        { from: [K.x + 30, ky + 14, K.y + 30], to: [K.x + 10, ky + 26, K.y + 10], look: [G.x, gy + 14, G.y], dur: 3.6 },
        { from: [G.x + 28, gy + 8, G.y + 20], to: [G.x + 14, gy + 16, G.y + 26], look: [G.x, gy + 14, G.y - 4], dur: 3 },
        { from: [K.x + 4, ky + 2.4, K.y + 9], to: [K.x + 2, ky + 2.1, K.y + 6], look: [K.x - 2, ky + 1.6, K.y + 1], dur: 2.2 },
      ], () => this.talk(DIALOG.c7_camp, () => { this.advance(); this.openSeal(0, true) }))
    }
    if (q.id === 'c7_gate') {
      const G = PLACES.gate7, gy = this.world.groundAt(G.x, G.y)
      return this.cine([
        { from: [G.x + 6, gy + 2.5, G.y + 14], to: [G.x + 3, gy + 2.2, G.y + 9], look: [G.x, gy + 1.8, G.y + 2], dur: 2.6 },
      ], () => this.talk(DIALOG.c7_gate, () => {
        this.world.setGate7(1)
        for (let i = 0; i < 3; i++) this.world.setSeal7(i, true, false)
        this.shake(1.2)
        this.cine([
          { from: [G.x + 34, gy + 10, G.y + 30], to: [G.x + 20, gy + 18, G.y + 34], look: [G.x, gy + 13, G.y - 4], dur: 3.4 },
        ], () => {
          const m = this.npcs.find((n) => n.id === 'masked')
          if (m) this.fx.burst(m.pos.clone().setY(m.pos.y + 1.2), 0x8a6aa0, 2)
          this.advance(); this.placeNpcs(); this.startHorde(true)
          this.hint('horde', '문에서 괴물이 계속 쏟아져요. 오르반 곁을 지키며 16마리를 막아 내세요')
        })
      }))
    }
    if (q.id === 'c6_trail') return this.talk(DIALOG.c6_trail, () => { this.give('c6_letter', 1); this.advance(); this.placeNpcs() })
    if (q.id === 'c5_tent') return this.talk(DIALOG.c5_tent, () => { this.give('c5_order', 1); this.advance() })
    if (q.id === 'c4_trail' || q.id === 'c4_fork' || q.id === 'c4_note') {
      this.fx.ring(new THREE.Vector3(q.marker[0], this.world.groundAt(q.marker[0], q.marker[1]), q.marker[1]), 0x8ad8ff, 5, 1)
      return this.talk(DIALOG[q.id], () => { if (q.id === 'c4_note') this.give('c4_letter', 1); this.advance() })
    }
    if (q.id === 'portal') {
      this.openPortalArea(true)
      this.talk(DIALOG.portal, () => this.advance())
    }
    if (q.id === 'c2_spy') {
      // 실비아가 나무 그늘에서 걸어 나와요
      const n = this.npcs.find((n) => n.id === 'sylvia')!
      const x = q.marker[0] + 3, z = q.marker[1] - 2
      n.pos.set(x, this.world.groundAt(x, z), z); n.avatar.root.position.copy(n.pos); n.avatar.root.visible = true
      n.avatar.root.rotation.y = Math.atan2(p.x - x, p.z - z)
      ;(n as Npc & { hidden?: boolean }).hidden = false; n.label.style.display = ''
      ;(this.save.flags ??= {}).met_sylvia = true
      this.talk(DIALOG.c2_spy, () => { this.advance(); n.avatar.root.visible = false; n.label.style.display = 'none'; (n as Npc & { hidden?: boolean }).hidden = true })
    }
    if (q.id === 'c3_cove') this.talk(DIALOG.c3_cove, () => { this.advance(); this.wakeCaptain(true) })
    if (q.id === 'c4_altar') { this.world.setAltar(true); this.talk(DIALOG.c4_altar, () => { this.advance(); this.wakeMorg(true) }) }
    if (q.id === 'c4_ruin') { ;(this.save.flags ??= {}).met_masked = true; this.shake(0.6); const { x: ux, y: uz } = PLACES.portal, uy = this.world.groundAt(ux, uz); this.cine([
      { from: [ux + 26, uy + 14, uz + 22], to: [ux + 14, uy + 6, uz + 16], look: [ux, uy + 3, uz], dur: 3.2 },
      { from: [ux - 6, uy + 1.6, uz - 1], to: [ux - 2, uy + 2.2, uz - 3], look: [ux, uy + 2, uz - 7], dur: 2.6 },
      { from: [ux + 4, uy + 1, uz + 8], to: [ux + 2, uy + 9, uz + 14], look: [ux, uy + 4, uz], look2: [ux, uy + 7, uz], dur: 2.8 },
    ], () => this.talk(DIALOG.c4_ruin, () => { this.advance(); this.ruinWave(); this.hint('hold', '유적 둘레에서 쏟아지는 괴물을 쓰러뜨려 펠릭스를 지켜요') })) }
    if (q.id === 'c2_tomb') this.talk(DIALOG.c2_tomb, () => { this.advance(); this.wakeGuardian(true) })
    // 'den' 은 굴에 들어가면 진행돼요
  }

  // ───── 조각배 ─────
  private boatMesh: THREE.Group | null = null
  private lastLand = new THREE.Vector3()
  private makeBoat() {
    const g = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.85 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.9 })
    // 배 바닥: 반쪽 원통을 늘려 앞뒤를 뾰족하게
    const hullG = new THREE.CylinderGeometry(0.85, 0.85, 4.2, 14, 6, true, Math.PI / 2, Math.PI)
    const pos = hullG.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 2.1, k = 1 - Math.pow(Math.abs(y), 2.4) * 0.85; pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * (0.55 + 0.45 * k)) }
    hullG.computeVertexNormals()
    const hull = new THREE.Mesh(hullG, new THREE.MeshStandardMaterial({ color: 0x8a5e3a, roughness: 0.85, side: THREE.DoubleSide }))
    hull.rotation.x = Math.PI / 2; hull.rotation.z = Math.PI; hull.position.y = 0.55
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 24), dark); rim.scale.set(0.82, 2.05, 1); rim.rotation.x = Math.PI / 2; rim.position.y = 0.56
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.4), wood); seat.position.set(0, 0.35, -0.3)
    const seat2 = seat.clone(); seat2.position.z = 1.1
    for (const sx of [-1, 1]) {
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), wood); oar.rotation.z = sx * 1.15; oar.position.set(sx * 1.25, 0.25, -0.2)
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.22), wood); blade.position.set(sx * 2.25, -0.2, -0.2); blade.rotation.z = sx * 1.15
      g.add(oar, blade)
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xffb040, emissiveIntensity: 2 })); lamp.position.set(0, 0.9, 1.9)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 5), dark); post.position.set(0, 0.65, 1.9)
    g.add(hull, rim, seat, seat2, post, lamp)
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
    return g
  }
  private boardBoat(x: number, z: number, yaw: number) {
    this.lastLand.copy(this.player.pos)
    this.boatMesh ??= this.makeBoat()
    this.scene.add(this.boatMesh)
    this.player.boat = this.boatMesh
    this.player.pos.set(x, WATER_Y, z)
    this.player.yaw = yaw
    this.fx.ring(new THREE.Vector3(x, WATER_Y + 0.05, z), 0xbfe8ff, 3, 0.5)
    this.hint('boat', '조각배: 방향키로 노를 저어요. 뭍 가까이에서 상호작용(E)으로 내릴 수 있어요. 섬에도 갈 수 있어요!')
  }
  private leaveBoat(x: number, z: number) {
    if (this.boatMesh) this.scene.remove(this.boatMesh)
    this.player.boat = null
    this.player.pos.set(x, this.world.groundAt(x, z), z)
    this.persist()
  }

  // ───── 감정 표현 ─────
  private command(t: string) {
    const EMOTES: Record<string, [Anim, number]> = {
      '/환호': ['cheer', 3], '/끄덕': ['yes', 2], '/인사': ['yes', 2], '/도리': ['no', 3], '/앉기': ['sit', 9999],
      '/절': ['interact', 2.2], '/팔짱': ['fold', 9999], '/두리번': ['look', 9999], '/말하기': ['talk', 9999],
    }
    const e = EMOTES[t.split(' ')[0]]
    if (!e) { this.hud.log('감정 표현: /인사 /환호 /끄덕 /도리 /절 /앉기 /팔짱 /두리번 /말하기', 'sys'); return }
    if (this.player.ride || this.player.dead) return
    this.player.emote = e[0]; this.player.emoteT = e[1]
  }

  // ───── 낮과 밤 (현실 1분 = 게임 1시간, 모두 같은 시간을 써요) ─────
  timeShift = 0
  hour() { return (((Date.now() / 60000 + this.timeShift) % 24) + 24) % 24 }
  private wasNight?: boolean
  // ───── 연속 사냥: 8초 안에 다음 몬스터를 잡으면 이어져요 ─────
  streak = 0
  private streakUntil = 0
  static STREAK_STEPS: [number, number, number][] = [[10, 10, 150], [25, 20, 500], [50, 35, 1500], [100, 50, 4000]] // [연속 수, 경험치 +%, 금화]
  private streakKill(e: Enemy) {
    if (e.bounty === 'hall_boss') return 0
    const now = performance.now()
    this.streak = now < this.streakUntil ? this.streak + 1 : 1
    this.streakUntil = now + 8000
    if (this.streak > (this.save.bestStreak ?? 0)) this.save.bestStreak = this.streak
    let pct = 0
    for (const [n, p, gold] of Game.STREAK_STEPS) {
      if (this.streak >= n) pct = p
      if (this.streak === n) { this.giveGold(gold); this.hud.banner(`연속 사냥 ${n}`, `경험치 +${p}% · 금화 ${gold}. 8초 안에 다음 몬스터를 잡으면 계속 이어져요`) }
    }
    this.hud.setStreak(this.streak, 1, pct)
    return Math.round(e.def.xp * pct / 100)
  }
  private streakTick() {
    if (!this.streak) return
    const left = (this.streakUntil - performance.now()) / 8000
    if (left <= 0) { this.streak = 0; this.hud.setStreak(0, 0, 0) } else this.hud.setStreak(this.streak, left, -1)
  }
  isNight() { const h = this.hour(); return h >= 20 || h < 5 }
  private dayT = 1
  private slowT = 0
  private applyDaylight(force = false) {
    if (this.zone !== 'field' || this.sys?.inHome) return
    const h = this.hour()
    const el = Math.sin(((h - 6) / 12) * Math.PI) // 해의 높이 (-1 ~ 1)
    const d = THREE.MathUtils.smoothstep(el, -0.18, 0.3)
    const dusk = Math.max(0, 1 - Math.abs(el) / 0.28) * (h > 12 ? 1 : 0.7)
    const ang = ((h - 6) / 12) * Math.PI
    this.renderer.setSun(_sunDir.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.38), 1 - d, dusk, mixC(0x9fb4ff, 0xfff1d6, 0xffa860, d, dusk))
    setNightGlow(1 - d)
    if (!force && Math.abs(d - this.dayT) < 0.004 && dusk < 0.01) return
    this.dayT = d
    const C = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k)
    const mix = (night: number, day: number, duskC: number) => C(night, day, d).lerp(new THREE.Color(duskC), dusk * 0.55).getHex()
    const r = this.renderer
    r.setSkyColors(mix(0x0b1430, 0x4b86d6, 0x4a4a8a), mix(0x1c2a52, 0xa9d0f2, 0xf09a6a), mix(0x151d34, 0xf3e3c8, 0xf0c090), mix(0x1a2442, 0xbfd8ee, 0xd8a088))
    r.hemi.intensity = 0.22 + d * 1.18
    r.hemi.color.set(mix(0x5a6aa8, 0xcfe6ff, 0xffd0b0))
    r.sun.intensity = 0.2 + d * 2.4
    r.sun.color.set(mix(0x9fb4ff, 0xfff1d6, 0xffa860))
    this.fogBase = (260 + d * 120) * (PERF.potato ? 0.6 : 1)
    ;(r.scene.fog as THREE.Fog).far = this.fogBase
  }

  // ───── 비밀 ─────
  findEgg(id: string) {
    const e = EGGS.find((x) => x.id === id)
    const eggs = (this.save.eggs ??= [])
    if (!e || eggs.includes(id)) return
    eggs.push(id)
    this.onEgg(e)
  }
  private onEgg(e: Egg) {
    this.hud.banner('✦ 비밀을 찾았어요', e.name)
    this.hud.log(`비밀 「${e.name}」: ${e.desc} (${this.save.eggs!.length} / ${EGGS.length})`, 'sys')
    this.fx.ring(this.player.pos.clone(), 0xffe6a0, 6, 1)
    if (e.id === 'e_moon') {
      const l = new THREE.PointLight(0xbfd8ff, 14, 16); l.position.set(SPOTS.park.x, 1.5, SPOTS.park.z); this.scene.add(l)
      setTimeout(() => l.removeFromParent(), 8000)
    }
    if (e.id === 'e_bow') this.shake(0.3)
    this.sys.checkAchievements()
    this.persist()
  }
  // 비밀을 모두 찾으면 몸 둘레에 별빛이 맴돌아요
  private aura: THREE.Points | null = null
  private weather: Weather | null = null
  private fogBase = 380
  private borderPrev: THREE.Vector3 | null = null
  // 그 자리의 하늘: 이름 대신 내리는 것과 안개로 땅이 달라졌음을 느껴요
  private pickWeather(): WeatherKind {
    const p = this.player.pos
    if (this.zone !== 'field' || this.sys.inHome) return 'none'
    const x = p.x, z = p.z
    if (volcanoK(x, z) > 0.45) return 'ash'
    if (snowK(x, z) > 0.55 || p.y > 140) return 'snow'
    if (desertK(x, z) > 0.6 && Math.sin(this.hour() * 0.7 + x * 0.0003) > -0.2) return 'sand'
    if (mushroomK(x, z) > 0.45) return 'spore'
    if (jungleK(x, z) > 0.5 && Math.sin(this.hour() * 0.9) > 0.1) return 'rain'
    if ((flowerK(x, z) > 0.4 || savannaK(x, z) > 0.6) && !this.isNight()) return 'pollen'
    return 'none'
  }
  private updateAura(dt: number) {
    if ((this.save.eggs?.length ?? 0) < EGGS.length) return
    if (!this.aura) {
      const n = 28, pos = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pos[i * 3] = Math.cos(a) * 0.9; pos[i * 3 + 1] = 0.3 + (i % 7) * 0.25; pos[i * 3 + 2] = Math.sin(a) * 0.9 }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      this.aura = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe6a0, size: 0.09, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }))
      this.scene.add(this.aura)
    }
    this.aura.position.copy(this.player.avatar.root.position)
    this.aura.rotation.y += dt * 0.8
    this.aura.visible = this.player.avatar.root.visible
  }

  // ───── 모험가 길드 의뢰 게시판 ─────
  private buildBoard() {
    const g = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.9 })
    for (const dx of [-1.1, 1.1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), wood); p.position.set(dx, 1.15, 0); g.add(p) }
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.85 }))
    plank.position.set(0, 1.55, 0); g.add(plank)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 0.5), wood); roof.position.set(0, 2.3, 0.08); roof.rotation.x = 0.25; g.add(roof)
    const paper = new THREE.MeshStandardMaterial({ color: 0xf2e8d0, roughness: 1 })
    for (const [x, y, r] of [[-0.75, 1.7, 0.05], [-0.1, 1.45, -0.08], [0.6, 1.75, 0.06], [0.75, 1.3, -0.04], [-0.6, 1.25, 0.1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.55), paper); m.position.set(x, y, 0.06); m.rotation.z = r; g.add(m) }
    g.position.set(BOARD_AT.x, this.world.groundAt(BOARD_AT.x, BOARD_AT.z), BOARD_AT.z)
    g.rotation.y = BOARD_AT.yaw
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true })
    this.scene.add(g)
    this.world.colliders.push({ x: BOARD_AT.x, z: BOARD_AT.z, r: 0.6 })
  }

  // ───── 채팅, 파티 ─────
  sendChat(text: string, party: boolean) {
    if (text.startsWith('/')) return this.command(text.trim())
    this.realm?.chat(text)
    if (/야호/.test(text) && this.player.pos.y > 30 && !this.save.eggs?.includes('e_echo')) {
      setTimeout(() => this.hud.log('...야호...', 'sys'), 900)
      setTimeout(() => this.hud.log('......호......', 'sys'), 1900)
      setTimeout(() => this.findEgg('e_echo'), 2600)
    }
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
  // 원형 메뉴 (Esc · Start · 메뉴 버튼)
  openMenu() {
    if (this.menuOpen || this.dialogOpen) return
    this.menuOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    const s = this.save
    const unread = s.mail!.filter((m) => !m.read).length
    radialMenu([
      { id: 'bag', label: '가방', icon: '囊' },
      { id: 'gear', label: '장비', icon: '甲' },
      { id: 'char', label: '능력치', icon: '人', badge: s.statPts ? String(s.statPts) : undefined },
      { id: 'tree', label: '스킬 트리', icon: '術', badge: s.skillPts ? String(s.skillPts) : undefined },
      { id: 'map', label: '지도', icon: '圖' },
      { id: 'quest', label: '퀘스트', icon: '卷' },
      { id: 'daily', label: '일일 과제', icon: '日', badge: s.daily && !s.daily.bonus ? String(s.daily.tasks.filter((t) => !t.done).length) : undefined },
      { id: 'life', label: '생활', icon: '工' },
      { id: 'social', label: '친구·길드', icon: '友', badge: unread ? String(unread) : undefined },
      { id: 'journal', label: '일지', icon: '誌' },
      { id: 'ach', label: '업적·칭호', icon: '功' },
      { id: 'codex', label: '도감', icon: '鑑' },
      { id: 'aff', label: '호감도', icon: '情' },
      { id: 'rep', label: '평판', icon: '名' },
      { id: 'pet', label: '펫', icon: '獸', badge: itemCount(s, 'pet_egg') + itemCount(s, 'pet_egg_gold') ? String(itemCount(s, 'pet_egg') + itemCount(s, 'pet_egg_gold')) : undefined },
      { id: 'mount', label: '탈것·집', icon: '馬' },
      { id: 'photo', label: '사진', icon: '影' },
      { id: 'set', label: '설정', icon: '設' },
      { id: 'patch', label: '패치 노트', icon: '新' },
      { id: 'about', label: '정보', icon: '問' },
      { id: 'title', label: '타이틀로', icon: '門' },
    ], (id) => {
      this.menuOpen = false
      if (id === 'map') return this.openMap()
      if (id === 'photo') return this.sys.openPhoto()
      if (id === 'title') { this.persist(); return this.exit() }
      this.openPanel(id)
    }, () => { this.menuOpen = false })
  }

  openMap() {
    if (this.menuOpen || this.dialogOpen) return
    this.menuOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    this.hud.openMap(() => { this.menuOpen = false })
  }

  private closeMenus() {
    document.querySelectorAll('.menu').forEach((e) => e.remove())
    this.menuOpen = false
  }

  get inTown() { return Math.hypot(this.player.pos.x, this.player.pos.z) < WALL_R + 2 }

  openPanel(start: string, shop = false) {
    if (!shop) this.shopStock = undefined
    if (this.menuOpen || this.dialogOpen) return
    this.menuOpen = true
    if (document.pointerLockElement) document.exitPointerLock()
    const net = this.net
    const ctx: ExtraCtx & PanelCtx = {
      save: this.save, player: this.player, toast: (t) => this.toast(t),
      reward: (g, items) => { this.giveGold(g); for (const [id, n] of items) this.give(id, n); this.persist() },
      sideHtml: () => this.side.listHtml(esc),
      stock: shop ? this.shopStock : undefined,
      social: net ? {
        nearby: () => [...net.remotes.values()].filter((r) => r.state && r.avatar && r.avatar.root.position.distanceTo(this.player.pos) < 40).map((r) => ({ id: r.peerId, name: r.state!.n })),
        online: (n) => !!net.peerByName(n),
        sendMail: (to, text) => net.mail(to, text),
        guildInvite: (id) => this.save.guild && net.guildInvite(id, this.save.guild),
        partyInvite: (id) => net.invite(id),
      } : undefined,
      goHome: () => { this.closeMenus(); this.fade(() => this.sys.enterHome()) },
      summon: () => void this.sys.toggleMount(),
      photo: () => { this.closeMenus(); this.sys.openPhoto() },
      mounted: () => !!this.player.ride,
    }
    if (start === 'social') for (const m of this.save.mail!) m.read = true
    const nearMerchant = () => shop || this.npcs.some((n) => n.id === 'merchant' && n.pos.distanceTo(this.player.pos) < 6)
    const extra = [
      ...(shop ? [{ id: 'shop', label: '상점', html: () => shopHtml(ctx) }] : []),
      { id: 'bag', label: '가방', html: () => bagHtml(ctx) },
      { id: 'gear', label: '장비', html: () => gearHtml(ctx) },
      { id: 'char', label: '능력치', html: () => statsHtml(ctx) },
      { id: 'tree', label: '스킬 트리', html: () => treeHtml(ctx) },
      { id: 'quest', label: '퀘스트', html: () => questHtml(ctx) },
      { id: 'daily', label: '일일 과제', html: () => this.extras.dailyHtml(esc) },
      { id: 'journal', label: '일지', html: () => journalHtml(ctx) },
      { id: 'life', label: '생활', html: () => lifeHtml(ctx) },
      { id: 'social', label: '친구·길드', html: () => socialHtml(ctx) },
      { id: 'ach', label: '업적·칭호', html: () => achHtml(ctx) },
      { id: 'codex', label: '도감', html: () => codexHtml(ctx) },
      { id: 'pet', label: '펫', html: () => this.pets.html(esc) },
      { id: 'aff', label: '호감도', html: () => this.aff.html(esc) },
      { id: 'rep', label: '평판', html: () => this.rep.html(esc) },
      { id: 'mount', label: '탈것·집', html: () => mountHtml(ctx) },
      { id: 'patch', label: '패치 노트', html: () => patchHtml() },
      { id: 'adv', label: '전직', html: () => this.advHtml() },
      ...(this.save.flags?.admin ? [{ id: 'admin', label: '관리자', html: () => this.adminHtml() }] : []),
    ]
    menuScreen({
      only: shop ? ['shop', 'bag'] : [start],
      redeem: (code) => this.redeem(code),
      settings: this.save.settings,
      statsHtml: () => statsHtml(ctx),
      extra,
      start: shop ? 'shop' : start,
      act: (a, v) => { if (a.startsWith('adm_')) { this.adminAct(a, v); return true } if (a.startsWith('pet_')) { const r = this.pets.act(a, v); if (r) this.persist(); return r } if (a === 'tmap') { this.closeMenus(); this.extras.readMap(); return false } if (a === 'advpick') { const m = masterOf(v); this.toast(m ? `${m.name}을(를) 찾아가 시험을 통과해야 해요` : '스승을 찾아가세요'); return false } const r = panelAct(ctx, a, v, this.inTown, nearMerchant()) || extraAct(ctx, a, v, document.querySelector('.menu') as HTMLElement); if (r) this.persist(); return r },
      applySettings: (reload) => this.applySettings(reload),
      save: () => this.persist(),
      toTitle: () => { this.menuOpen = false; this.exit() },
      wipe: () => { deleteSave(); location.reload() },
      close: () => { this.menuOpen = false }
    })
  }

  // ───── 전직 ─────
  private talkMentor() {
    const s = this.save, lv = s.level, job = this.player.job
    if (!s.adv1) {
      if (lv < ADV1_LEVEL) return this.talk([`교관 가렌: 나는 모험가 길드에서 전직을 맡고 있는 가렌일세.`, `가렌: ${job.name}의 길은 둘로 갈라지지. 서쪽의 방식과 동쪽의 방식. 레벨 ${ADV1_LEVEL}이 되면 다시 찾아오게. (지금 Lv.${lv})`])
      return this.talk([`가렌: 눈빛이 달라졌군. 이제 ${job.name}의 다음 길을 고를 때가 됐네.`, '가렌: 한 번 고르면 되돌릴 수 없으니 천천히 살펴보게.'], () => this.openPanel('adv'))
    }
    if (!s.adv2) {
      const a1 = adv1Of(s.adv1)!
      if (lv < ADV2_LEVEL) return this.talk([`가렌: ${a1.name}의 길은 어떤가? 한 계열만으로는 닿지 못하는 경지가 있지.`, `가렌: 레벨 ${ADV2_LEVEL}이 되면 반대 계열의 힘을 섞는 혼합 전직을 알려 주겠네. (지금 Lv.${lv})`])
      return this.talk([`가렌: 서쪽과 동쪽, 두 힘을 함께 다룰 그릇이 되었군.`, '가렌: 두 갈래 중 하나를 고르게. 이번에도 되돌릴 수 없네.'], () => this.openPanel('adv'))
    }
    return this.talk(['가렌: 이제 내가 가르칠 것은 없네. 남은 건 자네가 직접 길을 내는 것뿐이지.'])
  }
  private advHtml() {
    const s = this.save
    const card = (a: Adv1 | Adv2, cores: string[], extra: string) => `<div class="advcard" style="--ac:#${a.color.toString(16).padStart(6, '0')}">
      <h3>${esc(a.name)}</h3><div class="ln">${extra}</div><p>${esc(a.desc)}</p>
      ${cores.map((c) => `<div class="core">${c}</div>`).join('')}
      <p class="note">궁극기 이름: 「${esc(a.ult)}」 · 스킬 포인트 +3</p>
      <button class="btn primary" data-act="advpick" data-v="${a.id}">${esc(a.name)}(으)로 전직</button></div>`
    if (!s.adv1) {
      if (s.level < ADV1_LEVEL) return `<p class="note">레벨 ${ADV1_LEVEL}부터 1차 전직을 할 수 있어요.</p>`
      return `<h3>1차 전직 — 길을 고르세요</h3><div class="advpick">${adv1Options(this.player.job.id).map((a) => card(a, [`가지: ${a.branches.map((b) => esc(b.name)).join(' · ')}`, ...a.branches.map((b) => `<b>${esc(b.nodes[4].name)}</b> — ${esc(b.nodes[4].desc)}`)], `${a.line} 계열`)).join('')}</div>`
    }
    if (!s.adv2) {
      if (s.level < ADV2_LEVEL) return `<p class="note">레벨 ${ADV2_LEVEL}부터 2차 혼합 전직을 할 수 있어요.</p>`
      return `<h3>2차 혼합 전직 — 두 갈래 중 하나</h3><div class="advpick">${adv2Options(s.adv1).map((a) => card(a, [`<b>${esc(a.name)}</b> — ${esc(ADV_CORE_DESC[a.core])}`], '반대 계열의 힘을 섞어요')).join('')}</div>`
    }
    return '<p>모든 전직을 마쳤어요.</p>'
  }
  private advPick(id: string) {
    const s = this.save
    const a1 = ADV1.find((a) => a.id === id && a.job === this.player.job.id && !s.adv1 && s.level >= ADV1_LEVEL)
    const a2 = ADV2.find((a) => a.id === id && a.from === s.adv1 && !s.adv2 && s.level >= ADV2_LEVEL)
    const a = a1 ?? a2
    if (!a) return false
    if (a1) s.adv1 = a1.id; else s.adv2 = a2!.id
    s.skillPts = (s.skillPts ?? 0) + 3
    this.player.recalc(true)
    this.persist()
    this.closeMenus()
    this.fx.pillar(this.player.pos, a.color, 10, 1.4, 0.6)
    this.fx.ring(this.player.pos, a.color, 6, 0.8)
    this.shake(0.3)
    this.hud.banner(a1 ? '1차 전직' : '2차 혼합 전직', a.name)
    this.hud.buildSkills()
    this.toast(`${a.name}(으)로 전직했어요! 스킬 트리에 새 가지가 열렸어요 (스킬 포인트 +3)`)
    return true
  }

  // ───── 선물 코드 · 관리자 ─────
  private async redeem(raw: string) {
    const code = raw.trim().toUpperCase()
    if (!code) return '코드를 입력해 주세요'
    const fl = (this.save.flags ??= {})
    if (await isAdminCode(raw.trim())) {
      fl.admin = true; this.persist()
      setTimeout(() => { this.closeMenus(); this.openPanel('admin') }, 50)
      return '관리자 탭이 열렸어요'
    }
    const g = GIFT_CODES[code]
    if (!g) return '없는 코드예요'
    if (fl['code_' + code]) return '이미 받은 코드예요'
    fl['code_' + code] = true
    if (g.gold) this.giveGold(g.gold)
    for (const [id, n] of g.items) this.give(id, n, '선물:')
    this.persist()
    return g.text
  }

  private adminHtml() {
    const s = this.save
    const places = Object.entries(PLACES).filter(([k]) => k !== 'city')
    return `<div class="admin">
      <p class="note">관리자 전용 탭이에요. 시험할 때만 써 주세요.</p>
      <h3>캐릭터</h3><div class="abtns">
        <button class="btn" data-act="adm_lv" data-v="1">레벨 +1</button><button class="btn" data-act="adm_lv" data-v="10">레벨 +10</button>
        <button class="btn" data-act="adm_gold" data-v="10000">금화 +10000</button><button class="btn" data-act="adm_heal">완전 회복</button>
        <button class="btn" data-act="adm_god">무적 ${this.player.god ? '끄기' : '켜기'}</button><button class="btn" data-act="adm_items">회복약·재료 받기</button>
        <button class="btn" data-act="adm_weapon">전설 무기 받기</button></div>
      <h3>퀘스트 <small class="note">지금: ${esc(this.quest?.title ?? '끝')} (${s.quest})</small></h3><div class="abtns">
        <button class="btn" data-act="adm_q" data-v="-1">이전 퀘스트</button><button class="btn" data-act="adm_q" data-v="1">다음 퀘스트</button>
        ${[1, 2, 3, 4, 5].map((c) => `<button class="btn" data-act="adm_ch" data-v="${c}">${c}장 처음</button>`).join('')}</div>
      <h3>세계</h3><div class="abtns">
        <button class="btn" data-act="adm_fog">지도 안개 걷기</button><button class="btn" data-act="adm_time" data-v="12">낮으로</button><button class="btn" data-act="adm_time" data-v="22">밤으로</button>
        <button class="btn" data-act="adm_realms">숨겨진 왕국 모두 열기</button><button class="btn" data-act="adm_kill">주변 몬스터 없애기</button></div>
      <h3>순간이동</h3><div class="abtns">${places.map(([k]) => `<button class="btn" data-act="adm_tp" data-v="${k}">${PLACE_NAMES[k] ?? k}</button>`).join('')}<button class="btn" data-act="adm_tp" data-v="city">교역 도시</button></div>
    </div>`
  }

  private adminAct(a: string, v: string) {
    const s = this.save, p = this.player
    if (a === 'adm_lv') { for (let i = 0; i < Number(v); i++) p.gainXp(1e9) }
    if (a === 'adm_gold') this.giveGold(Number(v))
    if (a === 'adm_heal') p.healFull()
    if (a === 'adm_god') { p.god = !p.god; this.toast(p.god ? '무적을 켰어요' : '무적을 껐어요') }
    if (a === 'adm_items') { this.give('potion', 20); this.give('herb', 20); this.give('moonleaf', 10); this.give('iron_plate', 10) }
    if (a === 'adm_weapon') this.giveWeapon('전설', undefined, '관리자:')
    if (a === 'adm_q') { s.quest = Math.max(0, Math.min(QUESTS.length, s.quest + Number(v))); s.questCount = 0; this.placeNpcs() }
    if (a === 'adm_ch') { const i = QUESTS.findIndex((q) => q.chapter === Number(v)); if (i >= 0) { s.quest = i; s.questCount = 0; this.placeNpcs() } }
    if (a === 'adm_fog') { this.fog.reveal(0, 0, 4000); this.toast('지도 안개를 모두 걷었어요') }
    if (a === 'adm_time') this.timeShift += Number(v) - this.hour()
    if (a === 'adm_realms') this.realm?.openAll()
    if (a === 'adm_kill') { for (const e of this.enemies.enemies) if (!e.dead && e.pos.distanceTo(p.pos) < 40) e.takeDamage(1e9, p.pos) }
    if (a === 'adm_tp') {
      const pl = (PLACES as Record<string, THREE.Vector2>)[v]
      if (pl) { this.closeMenus(); this.fade(() => this.teleport(pl.x + 4, pl.y + 4)) }
      const tw = CTOWNS_ALL.find((t) => t.id === v)
      if (tw) { this.closeMenus(); this.fade(() => this.teleport(tw.x + 3, tw.z + 3)) }
    }
    this.persist()
  }

  private applySettings(reload: boolean) {
    const s = this.save.settings
    this.input.sensitivity = s.sensitivity
    this.fx.calm = s.hitFx === 'calm'
    this.renderer.autoRes = s.autoRes !== false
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
    // 집·투기장·균열처럼 지도 밖 먼 곳에 있으면, 다시 켰을 때 들어오기 전 자리에서 시작해요
    const pos = p.dead ? CITY_SPAWN : p.boat ? this.lastLand : this.depth?.active ? this.depth.ret : this.sys?.inHome ? this.sys.homeExit() : this.arena ? this.arena.ret : p.pos
    this.save.pos = [pos.x, pos.y, pos.z]
    if (this.fog) this.save.fog = this.fog.serialize()
    if (this.events) this.save.fieldEvent = this.events.snapshot()
    writeSave(this.save)
  }

  // ───── 매 프레임 ─────
  update(rawDt: number) {
    this.t += rawDt
    this.input.update()
    if (this.input.consume('menu')) this.openMenu()
    if (this.input.consume('bag')) this.openPanel('bag')
    if (this.input.consume('charsheet')) this.openPanel('char')
    if (this.input.consume('tree')) this.openPanel('tree')
    if (this.input.consume('map')) this.openMap()
    if (this.input.consume('chat')) this.hud.focusChat()
    if (this.input.consume('party')) this.partyAction()

    // 타격 정지
    let dt = rawDt
    if (this.stopT > 0) { this.stopT -= rawDt; dt = rawDt * 0.15 }
    // 완벽 회피 슬로모션: 적만 느려져요
    let edt = dt
    if (this.bulletT > 0) { this.bulletT -= rawDt; edt = dt * 0.22 }

    this.player.update(dt, rawDt)
    this.enemies.update(this.cut ? 0 : edt, this.t, this.camera)
    // 적과 겹치지 않게 밀어내기
    const pp = this.player.pos
    for (const e of this.enemies.enemies) {
      if (e.dead) continue
      const dx = pp.x - e.pos.x, dz = pp.z - e.pos.z
      const min = e.radius + 0.5
      const d = Math.hypot(dx, dz)
      if (d < min && d > 1e-4 && Math.abs(pp.y - e.pos.y) < 3) { pp.x = e.pos.x + (dx / d) * min; pp.z = e.pos.z + (dz / d) * min }
    }
    this.world.update(dt, this.t, this.camera.position, this.player.pos)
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

    this.updateCine(rawDt)
    // 5장 전에는 제국 국경 수비대가 길을 막아요 (남쪽 바닷가는 예외)
    // 성벽은 바다에서 북쪽 산맥까지 이어져 있고, 산을 넘어 돌아오는 길도 수비대가 지켜요
    if (this.save.quest <= QI('c5_road') && pp.x > EMPIRE_X + 0.5 && pp.x < 900 && pp.z > -720 && pp.z < 400 && !this.world.inDungeon(pp.x)) {
      if (this.borderPrev && this.borderPrev.x <= EMPIRE_X + 0.5) pp.x = EMPIRE_X + 0.5
      else if (this.borderPrev && this.borderPrev.z <= -720) pp.z = -720
      else if (this.borderPrev && this.borderPrev.x >= 900) pp.x = 900
      else pp.x = EMPIRE_X + 0.5
      if ((this.borderT -= rawDt) <= 0) { this.borderT = 4; this.toast(this.save.quest === QI('c5_road') ? '제국 국경이에요. 큰길의 관문으로 가 보세요' : '제국 국경 수비대가 길을 막아요. 아직은 넘어갈 수 없어요') }
    }

    (this.borderPrev ??= new THREE.Vector3()).copy(pp)
    // 상호작용
    const target = this.canControl() && !this.player.dead ? this.interactTarget() : null
    this.hud.setPrompt(target?.text ?? null)
    if (this.talkLock > 0) { this.talkLock -= rawDt; this.input.consume('interact') }
    else if (this.input.consume('interact') && target) target.run()
    this.checkReach()
    this.events?.update(rawDt)
    this.arenaTick(rawDt)
    this.extras?.update(rawDt)
    this.gathering?.update(rawDt)
    this.depth?.update(rawDt, this.time)
    this.fest?.update(rawDt)
    this.pets?.update(rawDt)
    this.race?.update(rawDt)
    if (performance.now() > this.wanderT) {
      this.wanderT = performance.now() + 5000
      if (this.wander?.refresh()) {
        const n = this.npcs.find((x) => x.id === 'wander')
        if (n) { n.pos.set(this.wander.pos.x, this.world.groundAt(this.wander.pos.x, this.wander.pos.z), this.wander.pos.z); n.avatar.root.position.copy(n.pos) }
        this.hud.log(`떠돌이 상인 마르코가 ${this.wander.where()} 어귀에 자리를 폈어요 (지도에 보랏빛 ◆)`, 'sys')
      }
    }
    if (!this.world.inDungeon(this.player.pos.x)) this.guilds.tick(rawDt, this.player.pos.x, this.player.pos.z, !!safeZoneAt(this.player.pos.x, this.player.pos.z) || !!townAtC(this.player.pos.x, this.player.pos.z))
    this.setZoneLook()
    this.side.update(rawDt, this.dialogOpen || !this.canControl())
    this.updateAura(rawDt)
    if (!this.weather) this.weather = new Weather(this.scene)
    this.weather.update(rawDt, this.player.pos)
    if (this.zone === 'field' && !this.sys.inHome) (this.renderer.scene.fog as THREE.Fog).far = this.fogBase * this.weather.fogScale()
    this.streakTick()
    if ((this.slowT += rawDt) > 0.5) {
      this.slowT = 0
      if (!this.world.inDungeon(this.player.pos.x) && !this.sys.inHome) this.fog.reveal(this.player.pos.x, this.player.pos.z, Math.abs(this.player.pos.x) < 500 && Math.abs(this.player.pos.z) < 450 ? 70 : 180)
      if (!this.world.inDungeon(this.player.pos.x) && !this.sys.inHome) this.travel.update()
      this.applyDaylight()
      this.weather?.set(this.pickWeather())
      const h = this.hour()
      const nn = this.isNight()
      if (this.wasNight !== undefined && nn !== this.wasNight && !this.world.inDungeon(this.player.pos.x)) {
        if (nn) this.hud.banner('밤이 깊었어요', '몬스터가 사나워지지만 경험치와 금화가 늘어요. 그믐달의 사냥감이 나타날지도 몰라요')
        else this.toast('날이 밝았어요. 밤의 몬스터들이 물러가요')
      }
      this.wasNight = nn
      this.hud.setClock(`${this.isNight() ? '☾' : '☀'} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}${this.save.settings.showFps ? ` · ${this.renderer.fps} FPS${this.renderer.resScale < 0.99 ? ` · 화질 ${Math.round(this.renderer.resScale * 100)}%` : ''}` : ''}`)
      if (this.canControl() && !this.dialogOpen) checkSecrets({ save: this.save, hour: () => h, playerPos: () => this.player.pos, emote: () => this.player.emote, found: (e) => this.findEgg(e.id) })
      for (const n of this.npcs) n.label.dataset.mark = this.side.mark(n.id)
      this.folk.setMarks((name) => this.side.mark(name))
    }
    this.sys.update(rawDt)
    if (this.canControl() && this.input.consume('mount')) void this.sys.toggleMount()
    if (this.canControl() && this.input.consume('build')) this.sys.toggleEdit()

    // NPC
    const v = new THREE.Vector3()
    this.folk.update(rawDt, this.player.pos, this.camera)
    if (this.canControl() && !this.dialogOpen) this.realm?.update(rawDt)
    for (const n of this.npcs) {
      if ((n as Npc & { hidden?: boolean }).hidden) { n.label.style.display = 'none'; continue }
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
        n: this.save.name, j: this.save.job, r: this.save.race, l: this.save.look, w: (p.item?.slot ?? 0) as 0 | 1, wl: p.item?.look ?? 0,
        p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], y: +p.yaw.toFixed(2), a: p.animName,
        hp: Math.round(p.hp), mhp: p.maxHp, lv: this.save.level, v: this.save.hasVrm, t: titleName(this.save) || undefined, g: this.save.guild
      }, performance.now())
      this.net.update(rawDt, this.player.pos)
      this.hud.setMic(this.net.voice.active, this.net.voice.talking)
    }

    this.hud.update(rawDt)
    this.touch?.setUltReady(this.player.ult >= 100)
    this.renderer.followSun(this.player.pos)
    // 물 반사 거울면과 낮은 안개 높이: 호수 옆이면 호수 높이, 아니면 바다 높이
    if ((this.waterT -= rawDt) < 0) {
      this.waterT = 0.5
      const pp2 = this.player.pos, lk = this.world.inDungeon(pp2.x) ? null : lakeAt(pp2.x, pp2.z, 1.08)
      atmos.waterY.value = lk ? (lk as { y: number }).y : WATER_Y
      // 바다 물결 빛무늬와 젖은 모래는 진짜 바다 가까이에서만 (바다보다 낮은 마른 땅에는 안 비쳐요)
      let sea = false
      for (let i = 0; i < 9 && !sea; i++) { const a = i * 0.785, rr = i ? 160 : 0, x = pp2.x + Math.cos(a) * rr, z = pp2.z + Math.sin(a) * rr; sea = landN(x, z) > 0.96 || seaD(x, z) > -60 }
      atmos.seaY.value = sea && !this.world.inDungeon(pp2.x) ? WATER_Y : -999
      this.renderer.setFogBase(this.world.groundAt(pp2.x, pp2.z) - 3)
    }
    tickAtmos(rawDt)
    this.lampLights?.update(rawDt, this.player.pos)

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
    this.folk.dispose()
    this.npcLayer.remove()
    document.querySelectorAll('.dmg-layer, .name-layer').forEach((e) => e.remove())
    document.body.classList.remove('is-touch')
  }
}
