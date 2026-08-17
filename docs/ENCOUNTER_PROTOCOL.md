# Encounter Protocol v1

Encounter 让两台 Android 设备在没有账号、后端或互联网的情况下建立 Peer Universe。NFC 用于近距离 bootstrap，BLE/GATT 用于后续加密消息传输。

本文描述 `v0.11.2-preview` 的实现状态。协议、simulation、native build 与 codec/crypto tests 已存在；本轮 UX 收口仅调整 Observer Profile 的现有公开设置入口，没有修改 Protocol v1、Native、Reader/HCE、BLE、GATT 或 Crypto。物理双机验证仍为 paused / pending。

## Fixed radio identifiers

- NFC HCE AID: `F04D59554E4956`（ASCII namespace `MYUNIV`）
- BLE Service UUID: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101`
- BLE RX Characteristic: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5102`
- BLE TX Characteristic: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5103`
- Protocol version: `1`

这些 UUID 在第一次公开预览前从早期私人日期 namespace 泛化。消息结构、Protocol v1、crypto derivation、commit state machine 与 backup schema 没有因此升级。首次公开版本不承诺兼容未公开的旧 radio identifiers。

## NFC bootstrap

Initiator 生成临时 ECDH key pair、nonce、session ID、短时 BLE session token 与过期时间，然后通过 HCE APDU 分片公开 bootstrap。Receiver 使用 Reader Mode 重组并验证：

- Protocol version；
- 必需字段；
- BLE Service UUID；
- session expiry。

Receiver Mode 使用 `FLAG_READER_NFC_A | FLAG_READER_SKIP_NDEF_CHECK`：Android HCE 的 ISO-DEP endpoint 通过 NFC-A 呈现；跳过 NDEF 检查避免系统在自定义 APDU SELECT 前执行 Tag/NDEF dispatch。Reader Mode 仅在 Activity `RESUMED` 时启用，pause 后由 Android 关闭并在仍活跃会话的 resume 时重新启用；UI 只有收到 `NFC_READER_ENABLED` 后才显示 Ready。

SELECT 命令按 CLA/INS/P1/P2/Lc/AID/Le 逐字节验证，固定为 `00 A4 04 00 07 F0 4D 59 55 4E 49 56 00`。Status Word、chunk header、Protocol version、chunk bounds、必填字段、expiry 与 bootstrap SHA-256 integrity 任一失败都禁止 BLE scan。

NFC payload 不包含完整 Owner repository、backup 或 Relationship Secret。

## BLE transfer

Initiator 在 HCE bootstrap 就绪的同时启动 BLE advertiser 和 GATT server，以固定 Service UUID 和本次随机 session token 广播。Receiver 只有在 Reader Mode 完整重组并验证 NFC bootstrap 后，才使用同一 token 启动 BLE scan，并以 GATT client 连接 Initiator。token 用于把 NFC bootstrap 与 BLE peer 绑定，广告中不放身份资料。

GATT 使用单一 RX 和 TX characteristic。较大 encrypted envelope 被分片，frame 带 message ID、sequence、总长度和 hash；接收端拒绝缺片、乱序 identity、长度或 hash 不一致。

## Session cryptography

双方使用临时 P-256 ECDH key agreement，结合 session ID、两个 nonce 与 Protocol version，通过 HKDF-SHA256 派生 256-bit session key。消息 envelope 使用 AES-256-GCM，additional authenticated data 绑定 session、message type 与 sequence。

临时 key 只服务本次 Encounter；Relationship Secret 是首次建立关系时生成的独立随机认证材料。

## Relationship authentication

首次关系由双方显式同意后建立，并保存共同的 Relationship ID 与 256-bit Relationship Secret。再次相遇会建立新的临时加密 session，并用 Relationship Secret 完成 HMAC challenge-response。

Universe ID 只是标识符，不是认证凭证。复制相同 Universe ID 到不同 Installation 不会自动获得可信关系。

测试和文档中的 secret 均为 deterministic test fixture 或非秘密占位符，不代表真实用户数据。

## Public Profile and privacy boundary

Public Profile 只在安全 session 和关系同意后交换。用户可以撤回公开字段；下一次同步使用完整 snapshot 替换旧缓存。

协议不传输 calibration answers、Star Wish 正文、Gift Token、Stardust 私人状态、local remark、Installation ID、developer state 或完整 backup。Relationship Secret 只在首次安全关系提交中交换，不出现在 UI 和日志。

## Commit state machine

首次关系和关系更新采用可恢复的两端 commit：

```text
PROPOSAL → ACCEPT/DECLINE
→ PUBLIC_PROFILE
→ RELATIONSHIP_SECRET (new relationship only)
→ COMMIT_READY
→ COMMIT
→ COMMIT_ACK
→ finalize Peer on both repositories
```

中断时 pending commit 保留在本地，可以恢复而不重复添加 Peer。认证、identity mismatch、expiry、session token、frame integrity 或 transport failure 会终止 session。

## Validation boundary

Vitest、Playwright simulation 与 Android JUnit 验证 codec、crypto、privacy、状态机、断点恢复、backup 后重认证和 profile refresh。普通 GitHub runner 不运行 NFC/BLE radio，也不启动 Android Emulator。

第二轮仍需在两台真实 Android 设备上验证 HCE/Reader、advertise/scan、GATT、权限、后台/前台切换与多机型行为，之后才能声称 physical Encounter 已验证。
