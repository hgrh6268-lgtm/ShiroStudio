<p align="center"><img width="72" alt="Shiro Studio" src="Artwork/Studio.svg">　<img width="72" alt="Shiro Editor" src="Artwork/Editor.svg"></p>

# ShiroStudio

在 Windows 上制作二维角色，用摄像头和麦克风驱动表情，向 OBS 输出透明画面。两个程序都内置示例角色**小扒菜**，使用独立的 Shiro v1 网格引擎。

**Windows x64 · v0.13.0 · 公开测试版**

**[下载直播助手 · Windows x64 便携版](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/download/v0.13.0/ShiroStudio-win-x64.zip)**　|　**[下载模型编辑器](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/download/v0.13.0/ShiroEditor-win-x64.zip)**

直播、面捕或桌面悬浮只需下载直播助手。完整解压后打开 `ShiroStudio.exe`。自己做角色可下载编辑器，解压后打开 `ShiroEditor.exe`。两个程序都内置小扒菜，首次试用可直接点「演示」或「示例」。

[官方可选插件：画面增强 · 空间引擎 v1.0.0](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/download/v0.13.0/SpatialEnhancement-v1.0.0.shiroext)（需要主程序 v0.13.0；直播助手压缩包内也附在 `extensions` 目录，**不会自动启用**）

[小扒菜模型包](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/download/v0.13.0/Xiaobacai-model.zip)（含高清版和兼容版）　|　[SHA-256 校验文件](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/download/v0.13.0/SHA256SUMS.txt)　|　[所有版本](https://github.com/hgrh6268-lgtm/ShiroStudio/releases)

需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。程序已包含 .NET 运行库。GitHub 自动生成的 Source code 压缩包只用于查看或构建源码。

本次发布的 EXE 未进行 Windows 代码签名。首次启动可能出现未知发布者提示。请从本仓库下载并保留系统安全防护。在下载目录用 PowerShell 运行 `Get-FileHash .\ShiroStudio-win-x64.zip -Algorithm SHA256`，与校验文件对照。

## 本次更新

- **画面增强改成独立扩展。** 主程序不再内置超分、锐化或调色算法；不启用扩展时保持原始渲染。扩展「画面增强 · 空间引擎」提供 AMD FSR 1（EASU + RCAS）、NVIDIA NIS（NVSharpen）、五档画质、锐化强度、可选写实滤镜和一个可定制的顶部快捷开关。
- **扩展 API 2。** 扩展可以用 `render.post.passes` 提交自己的 GLSL 后处理通道；`onInit` / `onSettings` 返回 `render` 即可实时生效，预览和 OBS 共用 `/ext-render` 的合并配置。`studio.ui` 支持按扩展设置显示、隐藏、改名或移动插件添加的顶部按钮。
- **保留完整角色体验。** 面捕、麦克风口型、透明直播、饰品试戴、全身联动与模型编辑器继续可用。Editor 新增扩展界面 API，并支持把画面增强相关能力扩展到 Studio。

扩展可在发布页单独下载，也位于仓库的 `示例扩展/画面增强（空间引擎）.shiroext`。在 Studio 打开「扩展 → 安装本地扩展」选择 `.shiroext`，核对 `studio.render` 与 `studio.ui` 权限后自行启用或禁用。主程序不会在未启用扩展时执行它的脚本。详细说明见 [v0.13.0 更新说明](https://github.com/hgrh6268-lgtm/ShiroStudio/releases/tag/v0.13.0)。

饰品仍由 Studio 绘制，依赖小扒菜的定位网格，不随 `.shiro` 角色包导出。若此前手动导入过旧的小扒菜副本，请在模型列表中改选内置模型。

![小扒菜佩戴饰品前后对比](docs/Accessories.png)

## 先试直播助手

![Shiro Studio 预览与面捕控制台](docs/Studio.png)

1. 启动 Studio，先点「演示」检查角色显示。无需摄像头即可看演示。
2. 选择设备，点击「开启面捕」，授权后正视镜头、自然闭嘴约一秒。需要时开启麦克风补充开口动作。
3. 在 OBS 新建浏览器源，地址填 `http://127.0.0.1:17846/obs`，建议 900 × 1080、30 帧。直播期间保持 Studio 运行。浏览器源接收角色画面，无需直接采集同一摄像头。

## 自己做一个角色

![Shiro Editor 新建工程](docs/Editor.png)

把分层 PSD 或透明 PNG 拖入 Editor 左栏。在「快速绑定」核对图层用途，调整曲面、网格和发束物理链。用「动作预览」检查，按 Ctrl+Shift+S 另存 .shiroproj 工程。导出 .shiro 后在 Studio 导入。运行包不保留完整的工程编辑信息。

- [工坊入门](Editor/工坊入门.md) · [从零做角色](Editor/从零做角色.md) · [Shiro v1 文件格式](FORMAT.md)
- [扩展开发与权限](扩展开发与使用.md) · [本地命令行和 MCP](Editor/Bridge/外部AI接入.md)

当前只支持 Shiro 格式，不能直接加载 Cubism 模型。新角色需要已分层的素材。复杂 PSD 特效、极端姿态和跨设备面捕效果需要手动检查。

## 隐私与扩展

摄像头和麦克风按需启用。应用在本机处理面捕与音量，OBS 通过本机回环地址取用画面。请勿把端口转发给外网。本机有访问权限的其他程序也可能读取本地输出。系统 WebView2 的更新及诊断由其自身设置管理。

Studio 的数据路径可在启动时按住 Shift 选择。Editor 自动草稿位于 `%LOCALAPPDATA%\ShiroEditor\Drafts`。两个应用共用本机扩展目录，权限分别启用。只安装可信扩展，按住 Ctrl 启动可暂停加载。通过 MCP 连接外部 AI 时，所选客户端能接收工作区中的素材信息和预览，请检查分享范围。

## 从源码构建

在 Windows x64 安装 .NET 10 SDK 和 WebView2 Runtime。在仓库根目录用 PowerShell 运行以下命令。首次还原依赖需要访问 NuGet。

```powershell
dotnet publish Studio/Shiro.csproj -c Release -o out/Studio
dotnet publish Editor/ShiroEditor.csproj -c Release -o out/Editor
dotnet run -c Release --project Checks -- (Resolve-Path out/Editor/ShiroEditor.exe).Path (Resolve-Path out/Studio/ShiroIndie.exe).Path
```

两个 EXE 都支持 `--verify` 和 `--verify-extensions` 自检。日志分别位于 `%TEMP%\ShiroIndieDiagnostics` 和 `%LOCALAPPDATA%\ShiroEditor\Checks`。自检不打开真实摄像头。报告问题时请附系统版本、程序版本、复现步骤和预期效果，先遮盖设备名称、个人路径等隐私信息。

## 授权

- 原创程序代码和 S 图标采用 [MIT](LICENSE)。
- 小扒菜采用 [CC BY 4.0](MODEL-LICENSE.md)，署名后可以改编、传播、商用。
- 请随分发包保留[第三方组件说明](THIRD_PARTY_NOTICES.md)和相应许可。
