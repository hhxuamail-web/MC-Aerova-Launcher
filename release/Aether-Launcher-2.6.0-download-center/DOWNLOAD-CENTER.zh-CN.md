# 下载中心架构

## 范围

Aether 在安装时从外部来源下载游戏文件。安装包不包含 Minecraft 客户端、运行库、资源、Java、加载器安装器、模组或整合包。

## 版本目录

版本目录来自当前配置的 Mojang 兼容版本清单。默认优先 BMCLAPI，失败时回退 Mojang 官方清单。当前目录包括：

- 正式版
- 快照
- 旧 Beta
- 旧 Alpha

选择版本后会读取对应版本元数据，并计算：

- 所需 Java 大版本
- 客户端大小
- 运行库与原生组件大小
- 资源索引大小
- 预计总下载大小
- 使用该版本的已有实例
- 当前元数据与文件来源

没有现代 `javaVersion` 字段的历史元数据，会根据发布时间和版本时代推断所需 Java。

## 安装流程

1. 选择 Minecraft 版本与加载器。
2. 检查加载器是否支持该版本。
3. 解析版本档案与 Java 要求。
4. 构建去重后的下载计划。
5. 下载客户端、运行库、原生组件、资源和日志配置。
6. 对发布方提供 SHA-1 的文件进行校验。
7. 保存合并后的版本档案，创建可读实例目录。

每个任务相互独立，可以同时运行。目标路径相同的文件会自动合并下载，多个实例不会重复请求同一个运行库或资源。

## 下载可靠性

- 镜像优先的 URL 解析
- 官方源与阿里云 Maven 回退
- 使用 `.part` 文件进行 HTTP Range 断点续传
- 无响应、低速与总时长保护
- 临时文件转为正式文件前校验 SHA-1
- 损坏或不完整的临时文件会先删除再重试
- 已续传字节会正确计入任务进度
- 每个任务独立记录当前文件、来源、速度、字节与阶段历史

## 数据来源

- `piston-meta.mojang.com`
- `bmclapi2.bangbang93.com`
- `resources.download.minecraft.net`
- `libraries.minecraft.net` 及兼容 Maven 镜像
- `meta.fabricmc.net`
- `maven.minecraftforge.net`
- `maven.neoforged.net`
- `api.modrinth.com`

## 测试

`node scripts/test-all-version-metadata.js` 会检查当前全部版本的客户端、Java 要求、运行库和下载计划。

`node scripts/test-concurrent-downloads.js` 会并行创建 Alpha 与 Beta 实例，检查任务隔离、当前文件、目录名称、完成状态以及 Java 8 启动命令。
