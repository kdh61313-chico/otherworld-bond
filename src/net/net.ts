import * as THREE from 'three'
import { joinRoom } from 'trystero'
import type { JobId, RaceId } from '../data'
import type { Look } from '../save'
import { Avatar, type Anim } from '../char/avatar'
import { JOBS } from '../data'
import { Voice } from './voice'

// 다른 플레이어에게 보내는 내 상태
export interface PeerState {
  n: string
  j: JobId
  r: RaceId
  l: Look
  w: 0 | 1
  wl?: number // 무기 모양
  p: [number, number, number]
  y: number
  a: Anim
  hp: number
  mhp: number
  lv: number
  v: boolean // VRM 사용 여부
  t?: string // 칭호
  g?: string // 길드
}

export interface Remote {
  peerId: string
  state: PeerState | null
  avatar: Avatar | null
  key: string
  target: THREE.Vector3
  label: HTMLDivElement
  vrmLoaded: boolean
  pendingVrm: ArrayBuffer | null
}

type Listener = {
  chat(from: string, text: string, party: boolean): void
  system(text: string): void
  invite(peerId: string, name: string): void
  partyChanged(): void
  peersChanged(): void
  mail?(from: string, text: string): void
  guildInvite?(peerId: string, from: string, guild: string): void
}

const APP_ID = (import.meta.env.VITE_APP_ID as string | undefined) || 'otherworld-bond-trial'

const esc = (t: string) => String(t).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

export class Net {
  remotes = new Map<string, Remote>()
  private sendSocial: ((d: { k: 'mail' | 'ginv'; n: string; t?: string; g?: string }, target: string) => void) | null = null
  party = new Set<string>()
  connected = false
  private room: ReturnType<typeof joinRoom> | null = null
  private sendState: ((s: PeerState) => void) | null = null
  private sendChat: ((d: { t: string; p: boolean }, target?: string[]) => void) | null = null
  private sendParty: ((d: { k: 'inv' | 'acc' | 'leave'; n: string }, target: string) => void) | null = null
  private sendVrm: ((buf: ArrayBuffer, target: string) => void) | null = null
  private layer: HTMLDivElement
  private lastSent = 0
  myVrm: ArrayBuffer | null = null
  myName = ''
  voice: Voice

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private on: Listener) {
    this.layer = document.createElement('div')
    this.layer.className = 'name-layer'
    document.body.appendChild(this.layer)
    this.voice = new Voice((m) => this.on.system(m))
  }

  connect() {
    if (this.room) return
    try {
      const room = joinRoom({ appId: APP_ID }, 'chapter1-world')
      this.room = room
      const st = room.makeAction<PeerState>('st')
      const chat = room.makeAction<{ t: string; p: boolean }>('chat')
      const party = room.makeAction<{ k: 'inv' | 'acc' | 'leave'; n: string }>('party')
      const vrm = room.makeAction<ArrayBuffer>('vrm')
      const social = room.makeAction<{ k: 'mail' | 'ginv'; n: string; t?: string; g?: string }>('soc')
      this.sendSocial = (d, target) => void social.send(d, { target })
      social.onMessage((d, { peerId }) => {
        if (d.k === 'mail' && d.t) this.on.mail?.(String(d.n).slice(0, 24), String(d.t).slice(0, 300))
        if (d.k === 'ginv' && d.g) this.on.guildInvite?.(peerId, String(d.n).slice(0, 24), String(d.g).slice(0, 16))
      })
      this.sendState = (s) => void st.send(s)
      this.sendChat = (d, target) => void chat.send(d, target ? { target } : undefined)
      this.sendParty = (d, target) => void party.send(d, { target })
      this.sendVrm = (buf, target) => void vrm.send(buf, { target })

      this.voice.attach(room)
      room.onPeerStream((stream, { peerId }) => this.voice.addPeer(peerId, stream))
      room.onPeerJoin(({ peerId }) => {
        this.ensure(peerId)
        this.voice.peerJoined(peerId)
        if (this.myVrm && this.myVrm.byteLength < 12 * 1024 * 1024) this.sendVrm?.(this.myVrm, peerId)
        this.on.peersChanged()
      })
      room.onPeerLeave(({ peerId }) => {
        this.voice.removePeer(peerId)
        const r = this.remotes.get(peerId)
        if (r) {
          if (r.state) this.on.system(`${r.state.n} 님이 떠났어요`)
          r.avatar?.dispose()
          r.label.remove()
          this.remotes.delete(peerId)
        }
        if (this.party.delete(peerId)) this.on.partyChanged()
        this.on.peersChanged()
      })
      st.onMessage((s, { peerId }) => {
        const r = this.ensure(peerId)
        const first = !r.state
        const key = `${s.j}|${s.r}|${JSON.stringify(s.l)}|${s.w}|${s.wl ?? 0}`
        r.state = s
        r.target.set(...s.p)
        if (first) this.on.system(`${s.n} 님이 근처에 있어요`)
        if (!r.avatar || (r.key !== key && !r.vrmLoaded)) this.rebuild(r, key)
        else if (r.key !== key) { r.key = key; r.avatar.setWeapon(JOBS[s.j].weapons[s.w], s.wl ?? 0) }
        if (first) { r.avatar!.root.position.copy(r.target); void this.applyVrm(r) }
      })
      chat.onMessage((d, { peerId }) => {
        const r = this.remotes.get(peerId)
        this.on.chat(r?.state?.n ?? '누군가', String(d.t).slice(0, 200), !!d.p)
      })
      party.onMessage((d, { peerId }) => {
        if (d.k === 'inv') this.on.invite(peerId, d.n)
        if (d.k === 'acc') { this.party.add(peerId); this.on.system(`${d.n} 님이 파티에 들어왔어요`); this.on.partyChanged() }
        if (d.k === 'leave') { this.party.delete(peerId); this.on.system(`${d.n} 님이 파티를 떠났어요`); this.on.partyChanged() }
      })
      vrm.onMessage((buf, { peerId }) => {
        const r = this.ensure(peerId)
        r.pendingVrm = buf as ArrayBuffer
        if (r.state) void this.applyVrm(r)
      })
      this.connected = true
    } catch (e) {
      console.warn('온라인 연결 실패', e)
      this.on.system('온라인 연결에 실패했어요. 혼자서 플레이해요.')
    }
  }

  private async applyVrm(r: Remote) {
    const buf = r.pendingVrm
    if (!buf || !r.state) return
    r.pendingVrm = null
        try {
          const old = r.avatar
          const av = new Avatar(r.state.l, r.state.r)
          av.setWeapon(JOBS[r.state.j].weapons[r.state.w], r.state.wl ?? 0)
          await av.loadVrm(buf)
          av.root.position.copy(old?.root.position ?? r.target)
          old?.dispose()
          r.avatar = av
          r.vrmLoaded = true
          this.scene.add(av.root)
        } catch { /* 잘못된 파일은 무시 */ }
  }

  disconnect() {
    this.voice.dispose()
    void this.room?.leave()
    this.room = null
    this.connected = false
    for (const r of this.remotes.values()) { r.avatar?.dispose(); r.label.remove() }
    this.remotes.clear()
    this.party.clear()
  }

  private ensure(peerId: string) {
    let r = this.remotes.get(peerId)
    if (!r) {
      const label = document.createElement('div')
      label.className = 'name-tag'
      this.layer.appendChild(label)
      r = { peerId, state: null, avatar: null, key: '', target: new THREE.Vector3(), label, vrmLoaded: false, pendingVrm: null }
      this.remotes.set(peerId, r)
    }
    return r
  }

  private rebuild(r: Remote, key: string) {
    const pos = r.avatar?.root.position.clone() ?? r.target.clone()
    r.avatar?.dispose()
    const s = r.state!
    r.avatar = new Avatar(s.l, s.r)
    r.avatar.setWeapon(JOBS[s.j].weapons[s.w], s.wl ?? 0)
    r.avatar.root.position.copy(pos)
    r.key = key
    this.scene.add(r.avatar.root)
  }

  publish(s: PeerState, now: number) {
    if (!this.sendState || now - this.lastSent < 100) return
    this.lastSent = now
    this.sendState(s)
  }

  chat(text: string, partyOnly: boolean) {
    if (!this.sendChat) return
    this.sendChat({ t: text, p: partyOnly }, partyOnly ? [...this.party] : undefined)
  }

  peerByName(name: string) { for (const r of this.remotes.values()) if (r.state?.n === name) return r.peerId; return null }
  mail(to: string, text: string) { const id = this.peerByName(to); if (!id || !this.sendSocial) return false; this.sendSocial({ k: 'mail', n: this.myName, t: text }, id); return true }
  guildInvite(peerId: string, guild: string) { this.sendSocial?.({ k: 'ginv', n: this.myName, g: guild }, peerId) }
  invite(peerId: string) { this.sendParty?.({ k: 'inv', n: this.myName }, peerId) }
  accept(peerId: string) { this.party.add(peerId); this.sendParty?.({ k: 'acc', n: this.myName }, peerId); this.on.partyChanged() }
  leaveParty() {
    for (const id of this.party) this.sendParty?.({ k: 'leave', n: this.myName }, id)
    this.party.clear()
    this.on.partyChanged()
  }

  nearestPeer(p: THREE.Vector3, max: number) {
    let best: Remote | null = null, bd = max
    for (const r of this.remotes.values()) {
      if (!r.avatar) continue
      const d = r.avatar.root.position.distanceTo(p)
      if (d < bd) { bd = d; best = r }
    }
    return best
  }

  update(dt: number, listener?: THREE.Vector3) {
    if (listener) this.voice.update(dt, listener, this.camera, (id) => {
      const r = this.remotes.get(id)
      return r?.avatar ? { pos: r.avatar.root.position, party: this.party.has(id) } : null
    })
    const v = new THREE.Vector3()
    for (const r of this.remotes.values()) {
      if (!r.avatar || !r.state) { r.label.style.display = 'none'; continue }
      const root = r.avatar.root
      const before = root.position.clone()
      if (root.position.distanceTo(r.target) > 30) root.position.copy(r.target)
      else root.position.lerp(r.target, Math.min(1, dt * 10))
      const diff = Math.atan2(Math.sin(r.state.y - root.rotation.y), Math.cos(r.state.y - root.rotation.y))
      root.rotation.y += diff * Math.min(1, dt * 10)
      const sp = before.distanceTo(root.position) / Math.max(dt, 1e-3)
      r.avatar.play(r.state.a as Anim)
      if (r.state.a === 'run') r.avatar.setLoopSpeed(Math.max(0.6, sp / 4.2))
      else if (r.state.a === 'sprint') r.avatar.setLoopSpeed(sp / 7)
      r.avatar.update(dt)
      v.copy(root.position).setY(root.position.y + r.avatar.height + 0.35).project(this.camera)
      const near = root.position.distanceTo(this.camera.position) < 60
      if (v.z < 1 && near) {
        r.label.style.display = 'block'
        r.label.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`
        r.label.innerHTML = `${r.state.t ? `<small class="ttl">「${esc(r.state.t)}」</small><br>` : ''}${this.party.has(r.peerId) ? '★ ' : ''}${esc(r.state.n)}  Lv.${r.state.lv}${r.state.g ? ` <small class="gld">&lt;${esc(r.state.g)}&gt;</small>` : ''}`
        r.label.classList.toggle('party', this.party.has(r.peerId))
        r.label.classList.toggle('talk', this.voice.isTalking(r.peerId))
      } else r.label.style.display = 'none'
    }
  }
}
