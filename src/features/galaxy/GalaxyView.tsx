import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { PeerUniverse, RelationshipKind, RelationshipProposalPreview, UniverseSnapshot } from '../../core/models/universe'
import { peerDisplayName } from '../../core/peers/PeerUniverseService'
import { universeRepository } from '../../core/repository'
import { zodiacService } from '../../core/zodiac/ZodiacService'
import { proposalLabel } from '../../core/proximity/protocol'
import { nativeEncounterController } from '../../services/encounter/NativeEncounterController'
import { universeEncounterNative } from '../../services/encounter/UniverseEncounterNative'
import { BirthConstellationField } from '../../components/space/BirthConstellationField'
import { createZodiacFormationSnapshot } from '../../core/zodiac/zodiacFormationSnapshot'

const relationships: Array<{ kind: RelationshipKind; label: string }> = [
  { kind: 'partner', label: '伴侣' }, { kind: 'bestie', label: '闺蜜' }, { kind: 'brother', label: '兄弟' },
  { kind: 'family', label: '亲人' }, { kind: 'friend', label: '好友' }, { kind: 'custom', label: '自定义' },
]

function relationshipText(peer: PeerUniverse): string {
  if (!peer.relationship) return '尚未确认'
  return peer.relationship.kind === 'custom' ? peer.relationship.customLabel || '自定义' : proposalLabel({ kind: peer.relationship.kind })
}

export function GalaxyView({ snapshot, onClose }: { snapshot: UniverseSnapshot; onClose: () => void }) {
  const [screen, setScreen] = useState<'galaxy' | 'encounter' | 'peer'>('galaxy')
  const [selectedPeerId, setSelectedPeerId] = useState<string>()
  const [encounterPeerId, setEncounterPeerId] = useState<string>()
  const [encounterRole, setEncounterRole] = useState<'choose' | 'initiator' | 'receiver'>('choose')
  const controller = useSyncExternalStore(nativeEncounterController.subscribe, nativeEncounterController.snapshot)
  const selectedPeer = snapshot.peers.find((peer) => peer.peerUniverseId === selectedPeerId)

  useEffect(() => { void nativeEncounterController.initialize(); if (universeEncounterNative.isAndroidNative) void nativeEncounterController.refreshCapabilities() }, [])

  const openPeer = (id: string) => { setSelectedPeerId(id); setScreen('peer') }
  return (
    <section className="galaxy-view" data-testid="galaxy-view">
      <header className="galaxy-header">
        <button type="button" onClick={screen === 'galaxy' ? onClose : () => setScreen('galaxy')} aria-label={screen === 'galaxy' ? '返回星球' : '返回我的星系'}>← <span>{screen === 'galaxy' ? '星球' : '我的星系'}</span></button>
        <div><small>PERSONAL GALAXY</small><h2>我的星系</h2><p>这里是与其他宇宙相遇、建立轨道并查看好友 Planet 的地方。</p></div>
        <i />
      </header>
      {screen === 'galaxy' && <GalaxyOverview snapshot={snapshot} onEncounter={(peerId, role = 'choose') => { setEncounterPeerId(peerId); setEncounterRole(role); setScreen('encounter') }} onPeer={openPeer} />}
      {screen === 'encounter' && <EncounterPanel snapshot={snapshot} state={controller} targetPeerId={encounterPeerId} initialRole={encounterRole} />}
      {screen === 'peer' && selectedPeer && <PeerDetail peer={selectedPeer} onSync={() => { void nativeEncounterController.startSync(selectedPeer.peerUniverseId); setEncounterPeerId(selectedPeer.peerUniverseId); setScreen('encounter') }} onUpdate={() => { setEncounterPeerId(selectedPeer.peerUniverseId); setScreen('encounter') }} onRemoved={() => { setSelectedPeerId(undefined); setScreen('galaxy') }} />}
    </section>
  )
}

function GalaxyOverview({ snapshot, onEncounter, onPeer }: { snapshot: UniverseSnapshot; onEncounter: (peerId?: string, role?: 'choose' | 'initiator' | 'receiver') => void; onPeer: (id: string) => void }) {
  const ordered = snapshot.galaxy.peerOrbitOrder.map((id) => snapshot.peers.find((peer) => peer.peerUniverseId === id)).filter(Boolean) as PeerUniverse[]
  const zodiac = zodiacService.get(snapshot.owner!.zodiacId!)
  const formation = useMemo(() => createZodiacFormationSnapshot(zodiac), [zodiac])
  return (
    <div className="galaxy-overview">
      <div className={`galaxy-system${ordered.length ? ' has-peers' : ''}`}>
        <div className="galaxy-birth-field" aria-hidden="true"><BirthConstellationField snapshot={formation} phase="edges" /></div>
        <div className="galaxy-self"><i /><span>{snapshot.universe.planetState.designation}</span></div>
        {[0, 1, 2].map((ring) => <i key={ring} className={`galaxy-ring galaxy-ring--${ring + 1}`} />)}
        {ordered.slice(0, 8).map((peer, index) => {
          const angle = -67 + index * 137.5
          const radius = 31 + (index % 3) * 10
          return <button key={peer.peerUniverseId} type="button" className={`galaxy-peer-orb galaxy-peer-orb--${peer.relationship?.kind ?? 'friend'}`} style={{ '--orbit-angle': `${angle}deg`, '--orbit-radius': `${radius}%` } as React.CSSProperties} onClick={() => onPeer(peer.peerUniverseId)} aria-label={`查看 ${peerDisplayName(peer)}`}><i /><span>{peerDisplayName(peer)}</span></button>
        })}
      </div>
      {!ordered.length ? <div className="galaxy-empty"><h3>尚未发现其他宇宙</h3><p>你的 Planet 正在这里，空轨道等待第一次真实相遇。</p><small>只有主动进入相遇时，NFC 与蓝牙临时信号才会开启。</small></div> : <p className="galaxy-count">已建立轨道&nbsp; {ordered.length}</p>}
      {!ordered.length ? <div className="galaxy-encounter-nodes" aria-label="宇宙相遇入口"><button type="button" onClick={() => onEncounter(undefined, 'initiator')}><i /><b>发起相遇</b><span>向外发送一条轨道请求</span></button><button type="button" onClick={() => onEncounter(undefined, 'receiver')}><i /><b>接收相遇</b><span>等待另一个 Universe 靠近</span></button></div> : <button className="galaxy-encounter-entry" type="button" onClick={() => onEncounter()}><i /><span>宇宙相遇</span><small>让两个宇宙在现实中靠近</small></button>}
      {snapshot.encounters.pendingCommits.map((commit) => <button className="pending-orbit-entry" type="button" key={commit.commitId} onClick={() => onEncounter(commit.peerUniverseId)}><span>上一次轨道建立尚未完成</span><small>{commit.remoteProfile.displayName || commit.remoteProfile.universeFingerprint} · 继续建立</small></button>)}
      {!!ordered.length && <div className="galaxy-peer-list"><small>ESTABLISHED ORBITS</small>{ordered.map((peer) => <button type="button" key={peer.peerUniverseId} onClick={() => onPeer(peer.peerUniverseId)}><i /><span><b>{peerDisplayName(peer)}</b><small>{relationshipText(peer)} · 上次同步 {new Date(peer.lastSyncedAt).toLocaleDateString('zh-CN')}</small></span><em>›</em></button>)}</div>}
    </div>
  )
}

export function EncounterPanel({ snapshot, state, targetPeerId, initialRole = 'choose' }: { snapshot: UniverseSnapshot; state: ReturnType<typeof nativeEncounterController.snapshot>; targetPeerId?: string; initialRole?: 'choose' | 'initiator' | 'receiver' }) {
  const target = snapshot.peers.find((peer) => peer.peerUniverseId === targetPeerId)
  const pending = snapshot.encounters.pendingCommits.find((commit) => commit.peerUniverseId === targetPeerId)
  const [role, setRole] = useState<'choose' | 'initiator' | 'receiver'>(target || pending ? 'initiator' : initialRole)
  const [kind, setKind] = useState<RelationshipKind>(target?.relationship?.kind ?? pending?.relationship.kind ?? 'friend')
  const [customLabel, setCustomLabel] = useState(target?.relationship?.customLabel ?? pending?.relationship.customLabel ?? '')
  const [starting, setStarting] = useState(false)
  const relationship = useMemo<RelationshipProposalPreview>(() => ({ kind, ...(kind === 'custom' && customLabel.trim() ? { customLabel: Array.from(customLabel.trim()).slice(0, 20).join('') } : {}) }), [kind, customLabel])
  const capabilities = state.capabilities
  const rolePermissionsGranted = role === 'initiator' ? capabilities?.initiatorPermissionsGranted : capabilities?.receiverPermissionsGranted
  const canStart = universeEncounterNative.isAndroidNative
    && capabilities?.nfcAvailable && capabilities.nfcEnabled
    && capabilities.bluetoothAvailable && capabilities.bluetoothEnabled && rolePermissionsGranted
    && (role !== 'initiator' || (capabilities.hceSupported && capabilities.bleAdvertisingSupported))
  const start = async () => { setStarting(true); try { if (pending) await nativeEncounterController.startSync(pending.peerUniverseId); else if (role === 'initiator') await nativeEncounterController.startInitiator(relationship, targetPeerId); else await nativeEncounterController.startReceiver() } finally { setStarting(false) } }

  if (state.phase === 'proposal' && state.role === 'receiver' && state.proposal && state.remoteIdentity) return <div className="encounter-request"><div className="encounter-detected"><i /><span>检测到另一个宇宙</span></div><h3>{state.remoteIdentity.displayName || state.remoteIdentity.fingerprint}</h3><dl>{state.remoteIdentity.zodiacId && <div><dt>星座</dt><dd>{zodiacService.get(state.remoteIdentity.zodiacId).nameZh} {zodiacService.get(state.remoteIdentity.zodiacId).symbol}</dd></div>}{state.remoteIdentity.planetDesignation && <div><dt>Planet</dt><dd>{state.remoteIdentity.planetDesignation}</dd></div>}<div><dt>Universe Fingerprint</dt><dd>{state.remoteIdentity.fingerprint}</dd></div></dl><p>对方请求与你建立：</p><strong>{proposalLabel(state.proposal)}</strong><div className="encounter-response"><button type="button" onClick={() => void nativeEncounterController.respond(false)}>拒绝</button><button type="button" onClick={() => void nativeEncounterController.respond(true)}>同意</button></div></div>
  if (state.phase === 'proposal' && state.role === 'receiver') return <div className="encounter-status encounter-status--confirming_remote"><div className="encounter-orbits"><i /><i /><span /></div><small>ENCOUNTER SESSION</small><h3>正在确认另一个宇宙</h3><p>尚未收到经过 Native 链路确认的远端身份。</p></div>
  if (state.phase === 'proposal') return <div className="encounter-status encounter-status--error"><div className="encounter-orbits"><i /><i /><span /></div><small>ENCOUNTER SESSION</small><h3>相遇中止</h3><p>发起端收到了只属于接收端的事件。</p></div>
  if (['preparing_initiator', 'preparing_nfc', 'waiting', 'confirming_remote', 'connecting', 'transferring', 'complete', 'declined', 'error'].includes(state.phase)) return <EncounterStatus state={state} />

  return (
    <div className="encounter-panel">
      <small>UNIVERSE ENCOUNTER</small><h3>宇宙相遇</h3><p>本次连接只在你停留于此处时工作。离开或超时后，NFC 与蓝牙相遇信号会关闭。</p>
      {role === 'choose' ? <div className="encounter-roles"><button type="button" onClick={() => setRole('initiator')}><i /><b>发起相遇</b><span>向另一个宇宙发送关系请求。</span></button><button type="button" onClick={() => setRole('receiver')}><i /><b>接收相遇</b><span>等待另一个宇宙靠近。</span></button></div> : pending ? <div className="pending-resume"><small>尚未完成的轨道</small><h4>{pending.remoteProfile.displayName || pending.remoteProfile.universeFingerprint}</h4><p>上一次已经确认「{proposalLabel(pending.relationship)}」轨道，但最终确认在连接中断前没有抵达。再次相遇会先验证原有关系材料，再继续完成。</p><button type="button" onClick={() => universeRepository.abandonEncounterCommit(pending.commitId)}>放弃上一次建立</button></div> : role === 'initiator' ? <div className="relationship-choice"><small>{target ? `调整与 ${peerDisplayName(target)} 的轨道` : '希望建立的轨道'}</small><div>{relationships.map((item) => <button key={item.kind} type="button" className={kind === item.kind ? 'is-selected' : ''} onClick={() => setKind(item.kind)}>{item.label}</button>)}</div>{kind === 'custom' && <input aria-label="自定义关系" maxLength={20} value={customLabel} onChange={(event) => setCustomLabel(event.target.value)} placeholder="例如：同学、发小、搭子" />}<p>对方会在接受前看到完整的关系名称。</p></div> : <div className="receiver-ready"><i /><p>打开接收状态后，请让发起方将手机靠近本机 NFC 感应区域。</p></div>}
      {!universeEncounterNative.isAndroidNative && <CapabilityNotice text="宇宙相遇需要在 Android APK 中使用。浏览器仅供协议模拟测试。" />}
      {capabilities && !capabilities.nfcAvailable && <CapabilityNotice text="当前设备不支持 NFC 碰一碰。其他宇宙功能不受影响。" />}
      {role === 'initiator' && capabilities?.nfcAvailable && !capabilities.hceSupported && <CapabilityNotice text="当前设备不支持发起端所需的 NFC 卡模拟；仍可在其他设备发起时接收相遇。" />}
      {role === 'initiator' && capabilities?.bluetoothAvailable && !capabilities.bleAdvertisingSupported && <CapabilityNotice text="当前设备不支持 BLE 广播；仍可在其他设备发起时接收相遇。" />}
      {capabilities?.nfcAvailable && !capabilities.nfcEnabled && <CapabilityNotice text="NFC 尚未开启。" action="前往系统设置" onAction={() => void nativeEncounterController.openSettings('nfc')} />}
      {capabilities?.bluetoothAvailable && !capabilities.bluetoothEnabled && <CapabilityNotice text="蓝牙尚未开启。" action="前往系统设置" onAction={() => void nativeEncounterController.openSettings('bluetooth')} />}
      {role !== 'choose' && capabilities && !rolePermissionsGranted && <CapabilityNotice text="附近设备权限未开启，因此暂时无法使用碰一碰。" action="重新授权" onAction={() => void nativeEncounterController.requestPermissions(role)} />}
      {role !== 'choose' && <div className="encounter-start-actions"><button type="button" onClick={() => setRole('choose')}>返回选择</button><button type="button" disabled={!canStart || starting || (!pending && kind === 'custom' && !customLabel.trim())} onClick={() => void start()}>{pending ? '继续建立' : role === 'initiator' ? '准备相遇请求' : '开始接收'}</button></div>}
      {snapshot.encounters.pendingCommits.length > 0 && <p className="pending-commit-note">检测到 {snapshot.encounters.pendingCommits.length} 条尚未完成的轨道提交；再次与对应宇宙相遇时可以继续。</p>}
    </div>
  )
}

function CapabilityNotice({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) { return <div className="capability-notice"><p>{text}</p>{action && <button type="button" onClick={onAction}>{action}</button>}</div> }

function EncounterStatus({ state }: { state: ReturnType<typeof nativeEncounterController.snapshot> }) {
  const copy = state.phase === 'preparing_initiator' ? '正在准备 HCE、BLE 广播与 GATT Server……' : state.phase === 'preparing_nfc' ? '正在准备 NFC Reader……' : state.phase === 'waiting' ? (state.role === 'receiver' ? 'NFC Reader 已准备，等待另一个宇宙靠近。' : 'NFC/HCE 已准备，等待另一台设备靠近。') : state.phase === 'confirming_remote' ? (state.role === 'receiver' ? '正在确认另一个宇宙……' : '等待接收端通过 BLE 建立安全连接……') : state.phase === 'connecting' ? '正在建立安全临时轨道……' : state.phase === 'transferring' ? '正在交换公开宇宙观测……' : state.resultMessage
  const title = state.phase === 'complete' ? '轨道稳定' : state.phase === 'error' ? (state.errorCode === 'SAME_UNIVERSE' ? '同一宇宙' : '相遇中止') : state.phase === 'declined' ? '轨道未建立' : state.phase === 'preparing_initiator' ? '正在准备发起端' : state.phase === 'preparing_nfc' ? '正在准备 NFC' : state.phase === 'confirming_remote' ? (state.role === 'receiver' ? '正在确认另一个宇宙' : '等待接收端连接') : state.role === 'receiver' ? '接收相遇已准备' : '相遇请求已准备'
  return <div className={`encounter-status encounter-status--${state.phase}`}><div className="encounter-orbits"><i /><i /><span /></div><small>{state.phase === 'complete' ? 'ORBIT STABLE' : 'ENCOUNTER SESSION'}</small><h3>{title}</h3><p>{copy}</p>{state.phase === 'transferring' && <div className="encounter-progress"><i style={{ width: `${Math.round(state.transferProgress * 100)}%` }} /></div>}{['complete', 'declined', 'error'].includes(state.phase) && <button type="button" onClick={() => void nativeEncounterController.cancel()}>返回我的星系</button>}</div>
}

function PeerDetail({ peer, onSync, onUpdate, onRemoved }: { peer: PeerUniverse; onSync: () => void; onUpdate: () => void; onRemoved: () => void }) {
  const [remark, setRemark] = useState(peer.localMetadata.localRemark ?? '')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const profile = peer.remoteProfile
  const zodiac = profile.zodiac ? zodiacService.get(profile.zodiac.id) : undefined
  const remove = () => { universeRepository.removePeer(peer.peerUniverseId); onRemoved() }
  const spectrum = profile.planet?.spectrum
  const remoteMotifs = profile.planet?.surfaceVisualSummary?.motifs ?? []
  return (
    <div className="peer-detail">
      <div className="peer-planet-snapshot" style={{ '--peer-light': profile.planet?.currentVisualStateSummary.lightLevel ?? .5, '--peer-primary-hue': spectrum?.primaryHue ?? 207, '--peer-secondary-hue': spectrum?.secondaryHue ?? 239 } as React.CSSProperties}>
        <i key={profile.planet?.snapshotRevision ?? profile.profileRevision}>{remoteMotifs.map((motif) => <b key={motif.motifId} className={`peer-motif peer-motif--${motif.motifId.replace('_', '-')}`} />)}</i>
        <span>{profile.planet?.planetDesignation ?? 'Planet —'}</span>
      </div>
      <small>LAST OBSERVED UNIVERSE</small>
      <h3>{peerDisplayName(peer)}</h3>
      {peer.localMetadata.localRemark && profile.displayName && <p className="remote-name">对方名称：{profile.displayName}</p>}
      <dl>
        <div><dt>关系轨道</dt><dd>{relationshipText(peer)}</dd></div>
        <div><dt>轨道认证</dt><dd>{peer.authState === 'verified' ? '已确认' : '旧数据 · 尚未验证'}</dd></div>
        <div><dt>上次同步</dt><dd>{new Date(peer.lastSyncedAt).toLocaleString('zh-CN')}</dd></div>
        {profile.birthday && <div><dt>生日</dt><dd>{String(profile.birthday.month).padStart(2, '0')}.{String(profile.birthday.day).padStart(2, '0')}</dd></div>}
        {zodiac && <div><dt>Zodiac</dt><dd>{zodiac.nameZh} {zodiac.symbol}</dd></div>}
        {profile.planet && <div><dt>Planet</dt><dd>{profile.planet.planetDesignation}</dd></div>}
        <div><dt>Fingerprint</dt><dd>{profile.universeFingerprint}</dd></div>
      </dl>
      {profile.signature && <div className="peer-signature"><small>SIGNATURE SNAPSHOT</small><i>{zodiac?.symbol}</i><span>{profile.signature.checksum.slice(0, 12)}</span></div>}
      <div className="peer-remark"><label htmlFor="peer-remark">本地备注</label><input id="peer-remark" maxLength={30} value={remark} onChange={(event) => setRemark(event.target.value)} placeholder={profile.displayName || profile.universeFingerprint} /><button type="button" onClick={() => universeRepository.setPeerLocalRemark(peer.peerUniverseId, remark)}>保存备注</button><p>备注只保存在这台设备，不会发送给对方。</p></div>
      <div className="peer-actions"><button type="button" disabled={peer.authState !== 'verified'} onClick={onSync}>再次相遇</button><button type="button" disabled={peer.authState !== 'verified'} onClick={onUpdate}>调整关系轨道</button><button className="quiet-danger" type="button" onClick={() => setConfirmRemove(true)}>移出本地星系</button></div>
      {confirmRemove && <div className="peer-remove-confirm"><p>这只会删除当前设备保存的这条轨道。由于《我的宇宙》没有服务器，对方设备上的记录不会被远程删除。</p><button type="button" onClick={() => setConfirmRemove(false)}>取消</button><button type="button" onClick={remove}>确认移出</button></div>}
      <p className="snapshot-note">这里显示的是上次相遇时收到的观测结果，并非实时在线状态。</p>
    </div>
  )
}
