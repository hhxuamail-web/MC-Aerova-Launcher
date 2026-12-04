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
4. 构建统一、去重后的文件清单，包含客户端、运行库、原生组件、资源索引、资源对象和日志配置。
5. 在联网前逐项检查已有文件的精确大小与 SHA-1，只把通过校验的项目标记为缓存。
6. 按类别下载缺失或损坏的文件；不再存在独立的“运行库已完成”可信状态。
7. 下载完成后复核本批次文件，并对整份清单执行最终审计。
8. 校验旧版虚拟资源目录，保存合并后的版本档案并创建可读实例目录。

每个任务相互独立，可以同时运行。目标路径相同的文件会自动合并下载，多个实例不会重复请求同一个运行库或资源。

## 下载可靠性

- 版本本体、资源和 Maven 分类测速选源
- Mojang、BMCLAPI、MCIM 与国内 Maven 多级回退
- BMCLAPI 运行库同时尝试 `/maven/` 与 `/libraries/`，单一路径不可用时不会阻塞整个阶段
- 文件级并发，每个文件只使用一条流式连接
- 使用 `.part` 文件进行 HTTP Range 断点续传
- 无响应与总时长保护
- 临时文件转为正式文件前校验 SHA-1
- 已有文件必须满足精确大小与 SHA-1 才能复用；同名、同大小但内容损坏的缓存会重新下载
- 整份文件清单审计通过后才提交实例，避免任务提前显示完成
- 损坏或不完整的临时文件会先删除再重试
- 已续传字节会正确计入任务进度
- 断点重试不会重复统计已经下载过的字节
- 每个任务独立记录当前文件、来源、速度、字节与阶段历史
- 支持暂停、继续和取消；暂停保留断点，取消清理未完成实例目录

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

`node scripts/test-download-integrity.js` 会验证同大小错误内容、错误大小、有效缓存以及 BMCLAPI `/maven`/`/libraries` 双路径。

`node scripts/test-rebuilt-download.js` 会在空目录中真实下载并审计完整实例。开发网络实测 `a1.2.6` 的 478 个文件、49,704,608 字节全部通过并到达 100%；随后同版本新实例完整复用共享缓存，网络下载为 0。
