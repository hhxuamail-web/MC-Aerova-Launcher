# PCL 源码与许可证审计

## 已审计源码

- HMCL 仓库：`https://github.com/HMCL-dev/HMCL`
- 仓库：`https://github.com/Meloong-Git/PCL`
- 分支：`main`
- 仓库说明：Minecraft 启动器 Plain Craft Launcher（PCL）
- 用于研究下载流程的公开模块：
  - `Modules/Minecraft/ModDownload.vb`
  - `Modules/Base/ModNet.vb`
  - `Pages/PageDownload/*`
  - `Pages/PageDownload/Resource/PageDownloadMod.xaml`
  - `Pages/PageDownload/Resource/PageDownloadCompDetail.xaml.vb`
  - `Pages/PageDownload/PageDownloadModify.vb`

## 许可证结论

仓库根目录的许可证文件名为英式拼写 `LICENCE`。它使用自定义文本，不是标准 SPDX 许可证，因此 GitHub 自动识别结果为 `NOASSERTION`。

文件标题为《PCL 分发有限许可》，并包含《PCL 存储库合理使用指南》。指南区分轻度与重度使用，并明确把“参考较大量内容重新实现 PCL 的下载 Java 版 Minecraft 等实质功能”列为重度使用。重度使用还包含以 PCL 开头命名、界面主色相必须为蓝色、显著署名与赞助链接、公开源码及其他启动器行为要求。

因此，该仓库不是 MIT、Apache、BSD、GPL 等可直接改编的标准宽松开源许可。源码公开可见不等于授予复制或改编实现代码的通用许可。

## Aether 的处理

Aether Launcher 没有复制 PCL 或 HMCL 的源码、图片素材、注释、界面标记或内部实现细节。下载引擎根据公开行为独立重写，详细记录见 [HMCL 与 PCL 下载流程审计](HMCL-DOWNLOAD-AUDIT.zh-CN.md)。

当前下载中心是独立实现，使用的数据与文件来源包括：

- Mojang 与 BMCLAPI 版本元数据和文件端点
- Fabric Meta
- Minecraft Forge Maven 与 promotion 元数据
- NeoForge Maven 与官方安装器
- Modrinth 公开 API

在研究公开流程后，独立实现的产品能力包括：

- 与下载队列分离的完整版本目录
- 正式版、快照与历史版本分类
- 安装前的单版本详情检查
- 加载器选择与运行环境准备
- 独立下载列表中的多版本并行任务，以及单文件单连接的文件级并发
- 按顺序执行的下载源回退、断点续传与哈希校验
- 包含目标兼容、类别与排序筛选、项目详情、指定版本与安装前依赖检查的模组中心

## 参考链接

- PCL 仓库：`https://github.com/Meloong-Git/PCL`
- PCL `LICENCE`：`https://raw.githubusercontent.com/Meloong-Git/PCL/main/LICENCE`
- PCL README：`https://raw.githubusercontent.com/Meloong-Git/PCL/main/README.md`

本文用于记录工程与许可证判断，不构成法律意见。
