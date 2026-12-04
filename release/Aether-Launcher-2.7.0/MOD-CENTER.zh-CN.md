# 模组中心

## 使用流程

1. 选择一个 Fabric、Forge 或 NeoForge 实例作为安装目标。
2. 按名称或玩法描述搜索 Modrinth。
3. 选择类别和排序方式。
4. 分页浏览兼容项目。
5. 打开项目详情页。
6. 选择具体兼容文件版本。
7. 检查主模组与必需前置依赖。
8. 安装所选精确版本。

目标实例决定每次搜索和依赖解析使用的 Minecraft 版本与加载器。

## 搜索

Modrinth 查询始终包含：

- `project_type:mod`
- 目标 Minecraft 版本
- 目标加载器

选择类别后会追加标准类别条件。

支持排序：

- 相关度
- 下载量
- 关注数
- 发布时间
- 更新时间

## 详情与版本选择

详情页会显示项目元数据、展示图、纯文本介绍、标签、下载量、关注数、Modrinth 外部入口，以及与目标实例兼容的全部版本。

用户可以选择具体文件，不再只能安装最新版。安装前会显示文件名、大小、版本号和发布渠道。

## 依赖计划

安装前，Aether 会按目标 Minecraft 版本与加载器递归解析 Modrinth 必需前置。

计划会显示：

- 当前选择的主模组
- 必需前置项目
- 前置兼容版本
- 文件名与大小
- 总下载体积

实际安装使用与详情页相同的依赖树。Modrinth 提供哈希时，下载会执行 SHA-1 校验。

## 来源

当前模组中心使用 Modrinth 公共 API。未配置 CurseForge API 时不会伪装成同时支持 CurseForge 搜索。

## 测试

- `node scripts/test-mod-center.js` 验证 Fabric、Forge、NeoForge 下的类别搜索、排序、项目详情、指定版本与依赖计划。
- `node scripts/test-mod-center-install.js` 会在隔离 Fabric 测试实例中安装指定 Iris Shaders 版本，并验证必需前置 Sodium 同时安装。
