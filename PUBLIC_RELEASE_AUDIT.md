# Public Release Audit — v0.11.2-preview

审计范围：当前工作区在首次本地 Git 初始化前的全部文件。发布策略为 Source Preview；不发布 APK/AAB，不自动创建或推送远端仓库。

## SAFE_PUBLIC

- `src/` 中的通用应用、领域模型、Repository、备份、渲染与 Encounter 实现。
- `android/` 中的 Android/Capacitor 源码、Gradle wrapper、NFC HCE/Reader 与 BLE/GATT 实现；生成目录和本地配置除外。
- Vitest、Playwright 与 Android JUnit 测试。测试身份和 token 均为明确的虚构或 deterministic test fixture。
- `src/content/private.example.ts`：只含 Aster/Nova 之外的通用虚构文案和不可兑换的 `deterministic-test-token`。
- README、正式公开文档、CI、release notes、GitHub metadata 建议和 6 张 `390×844` 精选截图。
- `android/keystore.properties.example`：只含 `REPLACE_WITH_*` 占位符，不含密钥或密码。

## REMOVE_FROM_PUBLIC

以下文件保留在用户本地，但由 `.gitignore` 排除，不进入首次提交：

- `src/content/private.ts`、`private/`、私人资源目录和 `*.myuniverse` 存档。
- `.env*`（仅保留 `.env.example`）、`android/local.properties`、`android/keystore.properties`、`*.jks`、`*.keystore`。
- 根目录和 build output 中现有的 Debug APK、AAB、Gradle output、Capacitor copied assets。
- `node_modules/`、`dist/`、`outputs/`、`artifacts/`、`work/`、`coverage/`、`test-results/`、Playwright report 和日志。
- `docs/STAGE_*`、旧阶段交付报告、旧版 `RELEASE.md`、旧内部 world/planet 报告。文件未删除，只是不纳入首次公开 Git。
- 本次截图用的 `.env.public-preview` 与 `public-preview-frame.html`；它们是本地采集辅助文件，不是产品运行依赖。

## LEGACY_COMPATIBILITY

以下 0825/Virgo 痕迹必须保留，并只存在于兼容实现或回归测试中：

- `LEGACY_UNIVERSE_ID = Universe-0825`：V1–V5 备份和旧 Owner 数据迁移识别。
- Signature I v1 frozen seed `Universe-0825|08-25|Virgo|...|signature-v1`：保证历史签名 byte-for-byte 稳定。
- 08.25、Virgo、旧 completion/milestone 与 migration fixtures：验证旧 Schema 能迁移到 V13，不会伪造新世界状态。
- 生日规则中的 08.25：用于验证“Owner birthday”是数据驱动逻辑，不是当前业务硬编码。

这些 fixture 是 `legacy compatibility` 或 deterministic test fixture，不代表当前默认身份，也不含真实 Relationship Secret。

## Encounter radio identifiers decision

首次公开前将仍带早期 `0825` 形态的 BLE Service/RX/TX UUID 泛化为固定协议常量：

- Service: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5101`
- RX: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5102`
- TX: `6f1f5d3e-9a2c-4b71-8d64-3c7e1a9f5103`

AID `F04D59554E4956` 解码为通用 `MYUNIV`，没有生日或私人含义，因此保留。Protocol v1 payload、ECDH/HKDF/AES-GCM、关系认证与 commit 状态机均未改变。TypeScript simulation、Android Native、公开文档和测试已同步；新 ID 由 Web 和 Android 单元测试冻结。由于旧 UUID 尚未形成公开/物理验证兼容面，本次是合理的低成本调整窗口。

## NEEDS_REVIEW

- 选择正式 LICENSE；当前仓库没有授予复用许可，见 `LICENSE_DECISION.md`。
- GitHub 仓库最终 public/private 选择、Description、Topics 与 Security Advisory 设置。
- 是否创建 `v0.11.2-preview` Release；本 Preview 不应附 APK。
- Production keystore/signing 的最终配置。
- 修复 role routing 后的下一轮两台真实 Android 设备 NFC/BLE smoke/regression 验证（Physical validation in progress）。

## Sensitive and path scans

- 已扫描：`08.25`、`08-25`、`0825`、`Universe-0825`、`Virgo`、`private`、`secret`、`password`、`keystore`、`token`、邮箱、手机号、本地用户名、Windows 绝对路径、私钥/API key/Bearer token 与 Relationship Secret。
- 公开候选文件的本地用户目录与 Codex 工作区绝对路径命中必须为 0（扫描规则本身不写入具体路径字面量）。
- 未发现真实姓名、私人照片、私人 Gift Token、私人存档、真实密钥、API key、Bearer token、手机号或本地绝对路径。
- `password` / `keystore` 命中仅来自安全文档、忽略规则和 `REPLACE_WITH_*` 配置占位符。
- `relationshipSecret` 命中属于字段名、加密协议实现或 deterministic tests；无硬编码真实值。

## Runtime offline audit

- Android manifest 不声明 `INTERNET` permission，且 `usesCleartextTraffic=false`。
- 产品源码未发现远程 HTTP API、Analytics、广告或 runtime backend 请求。
- npm/Gradle 安装依赖需要网络，这不改变 App runtime offline 边界。

## Validation

- TypeScript typecheck：通过。
- Vitest：40 files / 254 tests 通过；新增 Native lifecycle、strict AID、BLE gate、self-fallback 与 role-specific ready copy regression。
- Playwright：第二次全量 73 passed / 4 recording-only skipped；Encounter 12/12 与 Backup 6/6 通过。首次全量唯一既有 Planet 拖拽时序失败已单独复跑并在第二次全量通过。
- Production Web build：通过。
- 缺少 `src/content/private.ts` 时 typecheck 和 production build：通过，确认 public fallback 可用。
- Capacitor sync Android：通过。
- Android `testDebugUnitTest`：24 tests 通过；新增 Initiator/Receiver route plan、readiness 与 mixed-role invariant tests；Capacitor sync 与 `assembleDebug` 通过。
- 生成的 Debug APK 和所有 test/build output 均被忽略，不作为发布资产。

## Final public boundary

第一次物理 smoke test 已定位 Reader Mode Activity 生命周期和本机 hint 冒充 remote 的假阳性；第二轮录像又定位到 Receiver transport 泄漏进 Initiator 会话以及共享 ready copy 的 role routing 缺陷。当前修复增加 transport generation guard、Native role invariant 与角色专属 readiness，仍待下一轮物理验证。Production signing 未完成，License 未选择；这些是已如实披露的 Preview 限制。

# READY TO PUSH

前提：推送前由仓库所有者确认 LICENSE、公开可见性和 GitHub metadata；任何 GitHub Release 都不得附带当前 Debug APK。
