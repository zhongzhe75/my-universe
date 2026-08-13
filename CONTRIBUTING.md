# Contributing

感谢你关注《我的宇宙》。这是第一次公开源码预览，贡献流程先保持简单。

## Issues

- 新建 Issue 前请先搜索是否已有相同问题。
- Bug 请附最小复现步骤、预期结果、实际结果和相关日志；不要上传真实 `.myuniverse`、密钥或私人截图。
- Android、NFC 或 BLE 问题请附设备型号、Android 版本、双方设备角色（HCE / Reader）和权限状态。
- 明确区分 Web simulation、Android native build 与真实双机 radio 行为。

## Pull requests

- 保持修改聚焦，并说明行为或 privacy boundary 是否改变。
- 不提交 APK/AAB、Gradle output、录屏原文件、private content、真实 backup 或 signing material。
- 修改 Encounter wire/radio 常量时，同时更新 TypeScript、Kotlin、文档和 tests。
- 修改 Schema 或 backup 时，必须保留可解释的 migration path 和 round-trip tests。

提交前运行：

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

涉及 Android native code 时，再运行：

```powershell
npm run cap:sync
cd android
.\gradlew.bat testDebugUnitTest assembleDebug
```

