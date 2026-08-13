# Privacy

《我的宇宙》默认完全离线。本说明描述 `v0.11.0-preview` 当前代码边界，不替代应用商店隐私声明或法律意见。

## What the app does not use

- 不创建账号。
- 不连接应用后端。
- 不包含 Analytics 或广告 SDK。
- 不发起 App runtime 网络请求。
- 不把 Owner 数据同步到云端。

依赖安装和源码构建会访问 npm、Gradle、Google Maven 等 package repositories；这不属于 App runtime 数据传输。

## Local owner data

Owner Profile、校准答案、Planet 状态、Daily history、Celestial Event、Star Wish、Echo、Future Beacon、本地备注、Peer 关系与 Encounter 认证材料保存在本机应用空间。

Android manifest 禁止系统备份 (`allowBackup=false`)。用户主动导出的 `.myuniverse` 是主要可迁移副本。

## Encounter sharing

只有用户主动发起或接受 Encounter，并确认关系时，应用才会通过 NFC/BLE 交换 Public Universe Profile。公开设置控制显示名、生日月日、星座、Planet、Signature、性别和出生年份等字段；默认不公开性别与出生年份。

以下内容不进入 Public Profile：

- calibration answers；
- Star Wish 正文；
- Gift Token 与私人事件；
- Stardust 总量和私人 allocation；
- local remark / friend notes；
- Installation ID；
- developer settings 与 debug date；
- 完整 `.myuniverse` 存档。

关系建立后，本机会保存 Relationship Secret 用于再次相遇认证。它不显示在 UI 或日志中，但会进入用户主动导出的 backup，以便换机后保留关系连续性。

## Backup warning

`.myuniverse` 使用 SHA-256 checksum 检查意外损坏和内容完整性。它当前没有加密，也不是密码保险箱。任何能够读取该文件的人都可能看到其中的 Owner 数据、私人世界内容和关系认证材料。

用户应：

- 将 backup 保存在可信且受保护的位置；
- 不把真实 backup 上传到公开 Issue、代码仓库或聊天附件；
- 分享调试资料前使用虚构复现数据；
- 丢失控制权时按敏感个人文件处理。

格式细节见 [BACKUP_FORMAT.md](BACKUP_FORMAT.md)。

