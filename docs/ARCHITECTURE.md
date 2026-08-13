# Architecture

《我的宇宙》是 Android-first 的离线应用。React/TypeScript 层承载 UI、领域规则与本地 Repository；Capacitor 提供 Web 与 Android 容器边界；Encounter 的射频与 native crypto 由 Android Kotlin 实现。Web 运行面用于开发、测试与协议模拟，不代表 iOS 支持。

## Domain map

### OwnerProfile

保存本机拥有者的 Universe ID、显示名、生日、星座、性别选项与公开字段设置。Owner 数据默认只存在于本地；Encounter 通过 `PublicProfileService` 构造最小公开投影。

### Universe Domain

`UniverseSnapshot` 是本地世界的聚合状态，Schema 当前为 V13。`UniverseRepository` 负责读取、迁移、规范化、更新与持久化，并保持领域不变量。

### Planet Composition

Planet 不是一张静态图片。渲染状态由多个独立层组合：

```text
Base
+ Trait
+ Personalization
+ Temporal
+ Daily
+ Resonance
+ Event
+ Stardust Shaping
→ Rendered Planet
```

这种组合使旧历史、当天变化和用户塑形可以并存，而不是用单一“完成度”覆盖世界。

### Daily Celestial

`DailyCelestialEngine` 根据本地日期、Universe ID、Owner、校准 traits 与已有世界状态生成确定性的 Daily Observation 和 Celestial Event。同一输入可复现；运行时不需要远程服务。

### Temporal

重要事实进入 `UniverseMoment`。Moment 可以形成 `UniverseEcho`；Echo 又可参与 Hidden Signal 与 Echo Fragment。历史快照冻结发生当时的视觉事实，避免后续 Planet 变化重写过去。

### Future

Star Wish 与 Future Beacon 保存面向未来的本地坐标。Reveal rule 由本地日期与 Owner birthday 计算，不依赖推送或服务器计划任务。

### World Interaction Loop

用户从 Planet 观测世界信号，进入具体体验，再将结果写回 Repository。World capability 由已存在的结构事实推导，不读取 legacy completion 百分比。

### Peer Universe

Peer Universe 只缓存对方主动公开的 Profile Snapshot、本地备注、关系状态和认证材料。`localRemark` 只在本机存在；更新使用完整公开 Snapshot 替换，以允许对方撤回字段。

### Backup

`UniverseBackupService` 将可迁移状态封装为 `.myuniverse`，用 canonical serialization 和 SHA-256 checksum 校验完整性。导入通过 migration registry 规范化到 V13，并在覆盖前生成本地 safety backup。

## Platform boundaries

- `src/core`: 领域模型、规则、Repository、迁移、backup、simulation 与 crypto-compatible codec。
- `src/features` / `src/components`: React 界面和交互体验。
- `src/services`: storage、date、platform、backup file gateway 与 native Encounter adapter。
- `android/app/src/main`: Capacitor Android host、NFC、BLE/GATT、native crypto 与 Android tests。
- `e2e`: Playwright core flow 与模拟 Encounter；不声称验证物理 radio。

## Persistence and privacy

正式状态通过浏览器存储接口保存在 Android WebView 的本地应用空间。Android manifest 不声明 Internet permission，且源代码没有运行时 HTTP client。依赖安装与 Gradle 构建需要访问 package repositories，这与应用运行时离线是不同边界。

详细隐私边界见 [PRIVACY.md](PRIVACY.md)。

