# Android Build

本文说明从源码构建 `v0.11.0-preview`。当前 Application ID 为 `com.myuniverse.app`，versionCode 为 `13`，target/compile SDK 为 `35`，min SDK 为 `23`。

## Toolchain

- Node.js：`^20.19.0` 或 `>=22.12.0`（来自当前 Vite 7 engine requirement）。本次公开整理使用 Node `22.23.1` 验证。
- npm：随受支持的 Node 安装；本次使用 npm `10.9.8` 验证。
- JDK：本次使用 Temurin JDK `21` 验证。
- Android Studio / Android SDK：安装 Android SDK Platform 35，并让 Android Studio 管理 SDK tools。
- Gradle：使用仓库中的 wrapper `8.11.1`，不要依赖全局 Gradle。
- Android Gradle Plugin：`8.7.2`；Kotlin Gradle plugin：`1.9.25`。

Android Studio 的具体产品版本没有在项目中固定；应选择能支持上述 AGP、JDK 与 SDK 的版本。

## Install and verify web/domain code

```bash
npm install
npm run typecheck
npm test
npm run build
```

CI 使用 `npm ci` 从 lockfile 进行可重复安装；本地首次开发可以使用 `npm install`。

## Sync Capacitor Android project

```bash
npx cap sync android
```

也可以运行：

```bash
npm run cap:sync
```

后者会先执行 production Web build，再同步生成的 `dist` 到 Android 工程。同步产生的 copied web assets 和生成配置不进入 Git。

## Build Debug APK

Windows：

```powershell
cd android
.\gradlew.bat assembleDebug
```

macOS / Linux：

```bash
cd android
./gradlew assembleDebug
```

生成物位于 Android build output 中，并被 `.gitignore` 排除。本 Preview 不分发 Debug APK。

## Android Studio

1. 完成 `npm install`、`npm run build` 与 `npx cap sync android`。
2. 在 Android Studio 打开 `android/` 目录。
3. 等待 Gradle sync 完成，并确认 SDK Platform 35 可用。
4. 选择本地设备运行 Debug variant。

NFC/BLE Encounter 需要支持相应硬件和权限的真实 Android 设备。Web preview 只提供协议模拟，Android Emulator 不能作为物理双机射频验收。

## Signing

仓库只包含 `android/keystore.properties.example`。真实 `.jks`、`.keystore`、`keystore.properties` 与密码必须保存在仓库外。

Production keystore 尚未最终配置。没有 production signing 时生成的 Debug 或 unsigned artifact 都不是官方发布包，也不应作为 GitHub Release Asset。

## Offline boundary

npm 和 Gradle 会联网下载构建依赖。安装完成后的 App runtime 不需要账号、后端或网络请求；Android manifest 不声明 Internet permission。

