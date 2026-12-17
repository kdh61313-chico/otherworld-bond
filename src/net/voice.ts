import * as THREE from 'three'

// 근접 음성 채팅
// - 내 마이크 소리를 주변 플레이어에게 보내요 (서버 없이 기기끼리 직접)
// - 가까울수록 크게, 멀어지면 작게 들리고, 파티원은 거리와 상관없이 들려요
// - 말하는 방식: 키를 누를 때만(ptt) 또는 목소리를 감지(vad)

export type VoiceMode = 'ptt' | 'vad'

type RoomLike = {
  addStream: (s: MediaStream, o?: { target?: string | string[] }) => Promise<void>
  removeStream: (s: MediaStream, o?: { target?: string | string[] }) => void
}

interface PeerVoice {
  el: HTMLAudioElement
  src: MediaStreamAudioSourceNode
  gain: GainNode
  pan: StereoPannerNode
  an: AnalyserNode
  buf: Uint8Array<ArrayBuffer>
  talking: boolean
}

const HEAR_FULL = 6 // 이 거리 안은 최대 음량
const HEAR_MAX = 42 // 이 거리 밖은 안 들림
const VAD_LEVEL = 0.045
const VAD_HOLD = 0.45

const level = (an: AnalyserNode, buf: Uint8Array<ArrayBuffer>) => {
  an.getByteTimeDomainData(buf)
  let sum = 0
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v }
  return Math.sqrt(sum / buf.length)
}

export class Voice {
  mode: VoiceMode = 'ptt'
  volume = 1
  active = false
  talking = false
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private track: MediaStreamTrack | null = null
  private an: AnalyserNode | null = null
  private buf = new Uint8Array(512)
  private pttDown = false
  private vadHold = 0
  private peers = new Map<string, PeerVoice>()
  private room: RoomLike | null = null
  private right = new THREE.Vector3()

  constructor(private onState: (msg: string) => void) {
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || e.repeat) return
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      this.pttDown = true
    })
    addEventListener('keyup', (e) => { if (e.code === 'KeyV') this.pttDown = false })
    addEventListener('blur', () => { this.pttDown = false })
    addEventListener('pointerdown', () => { if (this.ctx?.state === 'suspended') void this.ctx.resume() })
  }

  /** 터치의 '말하기' 버튼 */
  setPtt(on: boolean) { this.pttDown = on }

  attach(room: RoomLike) {
    this.room = room
    if (this.stream) void room.addStream(this.stream).catch(() => {})
  }

  /** 새로 들어온 사람에게도 내 목소리를 보내요 */
  peerJoined(peerId: string) {
    if (this.room && this.stream) void this.room.addStream(this.stream, { target: peerId }).catch(() => {})
  }

  async start() {
    if (this.active) return true
    if (!navigator.mediaDevices?.getUserMedia) { this.onState('이 기기에서는 마이크를 쓸 수 없어요'); return false }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      })
    } catch {
      this.onState('마이크 권한이 없어서 음성 채팅을 켜지 못했어요')
      return false
    }
    this.track = this.stream.getAudioTracks()[0] ?? null
    if (this.track) this.track.enabled = false
    const ctx = this.audio()
    this.an = ctx.createAnalyser()
    this.an.fftSize = 512
    ctx.createMediaStreamSource(this.stream).connect(this.an)
    this.active = true
    if (this.room) void this.room.addStream(this.stream).catch(() => {})
    this.onState(this.mode === 'ptt' ? '음성 채팅을 켰어요. V 키를 누르는 동안 말할 수 있어요' : '음성 채팅을 켰어요. 말하면 자동으로 전달돼요')
    return true
  }

  stop() {
    if (!this.active) return
    if (this.stream) {
      try { this.room?.removeStream(this.stream) } catch { /* 이미 끊긴 연결 */ }
      this.stream.getTracks().forEach((t) => t.stop())
    }
    this.stream = null
    this.track = null
    this.an = null
    this.active = false
    this.talking = false
  }

  private audio() {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  addPeer(peerId: string, stream: MediaStream) {
    if (!stream.getAudioTracks().length) return
    this.removePeer(peerId)
    const ctx = this.audio()
    // 크롬은 원격 스트림을 오디오 요소에 붙여 둬야 WebAudio로 소리가 흘러요
    const el = new Audio()
    el.srcObject = stream
    el.muted = true
    void el.play().catch(() => {})
    const src = ctx.createMediaStreamSource(stream)
    const gain = ctx.createGain()
    gain.gain.value = 0
    const pan = ctx.createStereoPanner()
    const an = ctx.createAnalyser()
    an.fftSize = 512
    src.connect(an)
    src.connect(gain).connect(pan).connect(ctx.destination)
    this.peers.set(peerId, { el, src, gain, pan, an, buf: new Uint8Array(512), talking: false })
  }

  removePeer(peerId: string) {
    const p = this.peers.get(peerId)
    if (!p) return
    p.src.disconnect(); p.gain.disconnect(); p.pan.disconnect()
    p.el.srcObject = null
    this.peers.delete(peerId)
  }

  isTalking(peerId: string) { return this.peers.get(peerId)?.talking ?? false }

  /**
   * 매 프레임: 내 마이크 켜고 끄기, 거리에 따라 상대 음량 조절
   * where(peerId) → 그 사람 위치와 파티원 여부
   */
  update(dt: number, listener: THREE.Vector3, camera: THREE.Camera, where: (peerId: string) => { pos: THREE.Vector3; party: boolean } | null) {
    // 내 목소리
    if (this.active && this.track && this.an) {
      let on = false
      if (this.mode === 'ptt') on = this.pttDown
      else {
        if (level(this.an, this.buf as Uint8Array<ArrayBuffer>) > VAD_LEVEL) this.vadHold = VAD_HOLD
        else this.vadHold -= dt
        on = this.vadHold > 0
      }
      this.track.enabled = on
      this.talking = on
    }
    if (!this.peers.size || !this.ctx) return
    this.right.setFromMatrixColumn(camera.matrixWorld, 0)
    const t = this.ctx.currentTime
    for (const [id, p] of this.peers) {
      const w = where(id)
      let g = 0, pan = 0
      if (w) {
        const d = w.pos.distanceTo(listener)
        g = w.party ? 1 : Math.max(0, Math.min(1, 1 - (d - HEAR_FULL) / (HEAR_MAX - HEAR_FULL)))
        g *= g
        if (!w.party || d < HEAR_MAX) {
          const dx = w.pos.x - listener.x, dz = w.pos.z - listener.z
          const len = Math.hypot(dx, dz) || 1
          pan = ((dx * this.right.x + dz * this.right.z) / len) * Math.min(1, d / HEAR_FULL) * 0.8
        }
      }
      p.gain.gain.setTargetAtTime(g * this.volume, t, 0.08)
      p.pan.pan.setTargetAtTime(pan, t, 0.08)
      p.talking = g > 0.02 && level(p.an, p.buf) > VAD_LEVEL * 0.8
    }
  }

  dispose() {
    this.stop()
    for (const id of [...this.peers.keys()]) this.removePeer(id)
    void this.ctx?.close()
    this.ctx = null
  }
}
