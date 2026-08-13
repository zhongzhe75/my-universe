# `.myuniverse` Backup Format

`.myuniverse` 是《我的宇宙》的可迁移 JSON backup envelope。当前 Backup Format 为 V1，Repository Schema 为 V13。

## Envelope

顶层字段包括：

- `format`: 固定为 `my-universe-backup`；
- `formatVersion`: 当前为 `1`；
- `universeId`: backup 所属 Universe；
- `appVersion`: 导出 App 版本；
- `schemaVersion`: payload 的 Repository Schema；
- `exportedAt`: ISO timestamp；
- `checksumAlgorithm`: 当前为 `SHA-256`；
- `checksum`: canonical payload 的 checksum；
- `payload`: 可恢复的 Universe 状态。

## Checksum, not encryption

导出时，payload 先进行确定性的 canonical serialization，再计算 SHA-256。导入会在 migration 前验证 checksum。

Checksum 可以检测内容损坏或未预期变更，但不提供机密性，也不是密码认证或数字签名。当前格式没有加密；不要把 `.myuniverse` 当作保险箱。

## Payload boundary

payload 包含恢复世界连续性所需的 Owner、Universe、Planet、Daily、Temporal、Future、Peer、Encounter 与偏好状态。运行时 Installation ID 不会原样迁移；恢复设备会保留自己的 installation boundary。

Relationship Secret 会进入 backup，使已建立的 Peer 在换机恢复后仍能完成 challenge-response。由于文件未加密，backup 必须按敏感个人数据保存。

## Migration

Backup Format V1 支持 Schema V1–V13 的导入路径。旧 Schema 会经 `BackupMigrationRegistry` 迁移到 V13：

- 旧固定 identity 缺失时使用中性 setup-pending fallback；
- frozen historical text、Signature I 与已有关系认证数据按兼容规则保留；
- 旧 completion 只映射为 `legacyCompletion` 审计数据，不驱动当前世界能力；
- V12 Stardust 在 V13 中迁移为全部 free material，allocation 从空状态开始。

未来 Schema 高于当前支持版本时，导入会拒绝，避免旧 App 静默破坏新数据。

## Restore and round trip

恢复流程：解析 JSON → 检查 envelope → 验证 checksum → migration → 生成 safety backup → 写入 Repository → 重新读取并验证核心 identity/schema。

自动化测试覆盖正式导出、损坏 checksum、旧 Schema migration、round trip、Peer/Relationship Secret 连续性与 temporal privacy。

