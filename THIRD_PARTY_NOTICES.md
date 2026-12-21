# 第三方组件与来源

Shiro 原创代码、构建脚本及 S 图标按 MIT 提供。第三方组件保留原有许可，详见随附的 [licenses](licenses/) 文件夹。小扒菜单独采用 [CC BY 4.0](MODEL-LICENSE.md)。

| 组件和版本 | 用途及来源 | 随附条款 |
| --- | --- | --- |
| .NET 10.0.11 · Windows Desktop、.NET Runtime、ASP.NET Core Runtime | [Microsoft .NET](https://github.com/dotnet/core/blob/main/license-information.md)，自包含程序所需运行库 | licenses/microsoft.* 中的 MIT 许可和对应第三方声明 |
| WebView2 SDK 1.0.2903.40 | [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2903.40)，接口程序集及加载器 | [Microsoft 许可](licenses/WebView2-SDK.txt) 和 [第三方说明](licenses/WebView2-NOTICE.txt) |
| MediaPipe Tasks Vision 0.10.22-rc.20250304 | [Google MediaPipe](https://github.com/google-ai-edge/mediapipe) 的 JS 和 WASM 文件 | [Apache 2.0 及上游声明](licenses/MediaPipe.txt) |
| Face Landmarker float16 v1 | [Google 官方任务模型](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)，原包未改动 | [项目维护方的许可说明](https://github.com/google-ai-edge/mediapipe/issues/6355)，[Apache 2.0](licenses/Apache-2.0.txt) |
| 预览参考脸 | [MediaPipe 标准脸部网格](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) 的 468 个顶点，转为二维、翻转 Y 轴、坐标取整至小数点后三位，保存于 Studio/ui/neutral.js | [Apache 2.0](licenses/Apache-2.0.txt) |
| ag-psd 34.2.8 | [ag-psd](https://github.com/Agamnentzar/ag-psd)，原浏览器包改名为 Editor/ui/psd.js | [MIT 与附加声明](licenses/ag-psd.txt)，[base64-js](licenses/base64-js.txt)，[pako](licenses/pako.txt) |
| Jint 4.18.2 和 Acornima 1.9.1 | [Jint](https://github.com/sebastienros/jint) 与 [Acornima](https://github.com/adams85/acornima)，扩展脚本执行和解析 | [BSD-2-Clause](licenses/jint-LICENSE.txt)，[BSD-3-Clause](licenses/acornima-LICENSE.txt) |

ag-psd 内的颜色转换系数来自 pdf.js，Copyright 2012 Mozilla Foundation。JPEG 代码含 Copyright 2011 notmasteryet 的工作，均采用 [Apache 2.0](licenses/Apache-2.0.txt)。pako 内保留 zlib 原作者及许可说明，随附文本见 [zlib](licenses/zlib.txt)。

MediaPipe 模型文件的 SHA-256 为 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`。识别组件和模型由 Google 及相应贡献者提供。[模型说明](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)和[隐私说明](https://goo.gle/mediapipe-privacy)见上游文档。

公开构建使用电脑中单独安装的 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)，未随包分发固定版运行时。Microsoft、Google、OBS 等名称仅用于说明依赖或互操作性。

编辑器的可选 MCP 桥接需自行安装 [Python MCP SDK](https://github.com/modelcontextprotocol/python-sdk)。图标已随源码提供，仅重新生成图标时需要安装 [resvg-js](https://github.com/thx/resvg-js)。这些开发依赖不随程序二进制分发。

小扒菜的早期绑定使用了 [PSD2Live](https://github.com/tsunehimatoi/psd2live)，随附的运行模型使用 Shiro v1 格式。当前发布包不含 PSD2Live 程序或 Live2D Cubism SDK。
