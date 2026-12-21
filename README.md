<p align="center"><img width="72" alt="Shiro Studio" src="Artwork/Studio.svg">　<img width="72" alt="Shiro Editor" src="Artwork/Editor.svg"></p>

# ShiroStudio

在 Windows 上制作二维角色，用摄像头和麦克风驱动表情，向 OBS 输出透明画面。两个程序都内置示例角色**小扒菜**，使用独立的 Shiro v1 网格引擎。

**Windows x64 · v0.1.0-beta.1 · 公开测试版**

## 下载

到本仓库的 **Releases** 选择对应的 ZIP，解压后直接运行。电脑需有 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。程序已包含 .NET 运行库，无需另装 .NET SDK。

| 你想做什么 | 下载包 | 打开 |
| --- | --- | --- |
| 直播、面捕或桌面悬浮 | ShiroStudio-win-x64.zip | ShiroIndie.exe |
| 用分层 PSD 或透明 PNG 制作角色 | ShiroEditor-win-x64.zip | ShiroEditor.exe |
| 单独获取示例角色 | Xiaobacai-model.zip | 在 Studio 里导入小扒菜.shiro |

本版本没有数字签名。请从项目发布页下载，用随附的 SHA256SUMS.txt 核对压缩包。PowerShell 中可以用 `Get-FileHash .\ShiroStudio-win-x64.zip` 查看哈希值。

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
