# My Universe / 我的宇宙

一个完全离线、会随着时间持续变化的私人数字宇宙。

创建自己的 Planet，观察每日天象，使用星尘塑造世界，留下星愿和未来坐标，让时间在 Planet 上留下回声，并在现实中通过 NFC/BLE 与另一个《我的宇宙》建立轨道。

没有账号，没有云端，没有完成度，也没有结局。

**宇宙可以建立，但永远不会完成。**

`v0.11.2-preview` 是第一次公开源码 Preview，不是正式稳定版本。当前目标平台是 Android；Web 版本用于开发和自动化测试。

## Screenshots

所有截图使用虚构测试身份 `Aster / 03-12 / Pisces`，不包含私人存档或真实关系资料。

<table>
  <tr>
    <td><img src="docs/assets/screenshots/01-planet-home.png" alt="Planet Home" width="260"><br><sub>Planet Home · Planet、出生星域与 World Scene</sub></td>
    <td><img src="docs/assets/screenshots/02-zodiac-star-map.png" alt="Zodiac Star Map" width="260"><br><sub>Zodiac / Star Map · Birth Formation 与 Signature 空间</sub></td>
    <td><img src="docs/assets/screenshots/03-daily-celestial.png" alt="Daily Celestial" width="260"><br><sub>Daily Celestial · 今日天象与 Celestial Event</sub></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/04-stardust-shaping.png" alt="Stardust Shaping" width="260"><br><sub>Stardust Shaping · Surface Glow、Dust Ring 与 Micro Satellite</sub></td>
    <td><img src="docs/assets/screenshots/05-temporal-echo.png" alt="Temporal Echo" width="260"><br><sub>Temporal / Echo · 时间在 Planet 上留下的回声</sub></td>
    <td><img src="docs/assets/screenshots/06-galaxy-encounter.png" alt="My Galaxy Encounter" width="260"><br><sub>My Galaxy / Encounter · simulated peer data；物理 NFC/BLE 双机验证仍待完成</sub></td>
  </tr>
</table>

## 核心能力

### Your Planet

Planet 根据身份、星座、选择和审美逐渐形成，并继续受时间、天象、事件与星尘塑形影响。

### Zodiac Birth Field

十二星座各自拥有独立的 Birth Formation；校准产生可冻结、可兼容的 Universe Signature。

### Daily Celestial

新的本地日期形成新的天象与 Celestial Event。生成过程由本地数据和确定性种子驱动。

### World Shaping

星尘可以分配或解聚，并形成地表微光、尘环与微型卫星等真实世界状态。

### Time & Future

Moment、Echo、Hidden Signal、Star Wish 与 Future Beacon 让过去和未来继续存在于 Planet 中。

### Universe Encounter

Android 上通过 NFC bootstrap 与 BLE/GATT 离线建立 Peer Universe，在双方确认后交换公开 Snapshot。Initiator 使用 HCE、BLE advertiser 与 GATT server；Receiver 使用 NFC Reader Mode、BLE scan 与 GATT client。

### Offline & Portable

无账号、无后端；本地 Repository 保存世界，`.myuniverse` 文件用于备份、迁移与恢复。

## 产品哲学

My Universe is not designed around completion, levels, streaks, or mandatory daily tasks.

《我的宇宙》没有完成度、签到、等级或结束条件。用户不需要“完成这个 App”；离开一段时间不会受到惩罚，回来时世界仍然保留已经发生的时间。

更多背景见 [World Philosophy](docs/WORLD_PHILOSOPHY.md)。

## 当前状态

### NFC/BLE Encounter

```text
Implementation:
✓ protocol v1
✓ native implementation
✓ crypto/codec tests
✓ simulation / automated regression
⚠ physical multi-device radio validation paused / pending
```

先前的物理双机 smoke test 暴露并修复了 Reader Mode 生命周期、严格 AID 校验、本机身份假阳性与角色路由问题。协议、native 实现以及自动化/模拟回归已经存在；更广泛的物理多设备射频兼容性验证目前暂停并仍待完成。自动化验证协议状态机与隐私边界，但不能替代两台真实 Android 设备上的 NFC HCE、Reader Mode、BLE advertisement、GATT 和系统权限行为。

### Binary distribution

**No official APK is distributed in this preview.**

`v0.11.2-preview` 仅发布源码。完成物理多设备 NFC/BLE 验证与 production signing 后，才会考虑提供正式签名的 Android binary。请勿将本地 Debug APK 视为官方分发包。

## Quick Start

需要满足 Vite 的 Node.js 要求：`^20.19.0` 或 `>=22.12.0`。

```bash
npm install
npm run typecheck
npm test
npm run build
npx cap sync android
```

Windows 下构建 Debug APK：

```powershell
cd android
.\gradlew.bat assembleDebug
```

完整环境、SDK 与签名说明见 [Android Build](docs/ANDROID_BUILD.md)。

## 技术结构

- React 19、TypeScript、Vite
- Capacitor 7、Android Native Kotlin/Java
- NFC HCE / Reader Mode、BLE / GATT
- Web Crypto 与 Android native crypto
- 本地 Repository 与 `.myuniverse` backup
- Vitest、Playwright、Android JUnit

架构入口见 [Architecture](docs/ARCHITECTURE.md)。协议与数据格式见 [Encounter Protocol](docs/ENCOUNTER_PROTOCOL.md) 和 [Backup Format](docs/BACKUP_FORMAT.md)。

## Privacy

默认完全离线：无账号、无后端、无 Analytics、无广告，也没有 App runtime 网络请求。Owner 数据保存在本地；Public Profile 只在用户主动 Encounter 并确认时交换。

`.myuniverse` 当前使用 SHA-256 checksum 检查完整性，不是加密保险箱。Relationship Secret 会进入备份以保留重遇认证能力，因此用户应妥善保存备份文件。详见 [Privacy](docs/PRIVACY.md)。

## Contributing & Security

提交 Issue 或 Pull Request 前请阅读 [Contributing](CONTRIBUTING.md)。安全问题请按 [Security Policy](SECURITY.md) 中的私密报告方式处理。

## License

License: not selected yet.

当前没有授予开源复用许可。公开可见不等于允许复制、修改或再分发；详见 [License Decision](LICENSE_DECISION.md)。
