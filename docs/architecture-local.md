# 本地迁移阶段架构说明

> 这份文档解释“现在如何在一台 Windows 电脑上工作”。长期目标设计仍保存在 [`legacy/ARCHITECTURE.md`](../legacy/ARCHITECTURE.md)，但其中的 CDN、对象存储和自动部署暂不实施。

## 1. 当前目标

当前不是把网站发布到互联网，而是在本机完成三件事：

1. 建立一套干净的新数据库结构；
2. 证明旧 WordPress 数据可以稳定、重复地转成新结构；
3. 用 Directus 编辑数据，并用 Astro 在本机正确显示。

第一阶段只需要本机浏览器访问 `localhost`。默认不把 MySQL 或 Directus 暴露给局域网其他设备；确实需要多设备验收时再单独开放 Astro 端口。

## 2. 本地数据流

```mermaid
flowchart LR
    Legacy[legacy/db/all.sql + uploads] --> ETL[迁移命令]
    ETL --> TestDB[(madproducer_migration_test)]
    ETL --> DevDB[(madproducer_dev)]
    Admin[浏览器中的 Directus] --> Directus[Directus localhost]
    Directus --> DevDB
    Directus --> Files[.local-data/directus/uploads]
    Astro[Astro localhost] --> Directus
    Browser[本机浏览器] --> Astro
    Translate[文章翻译 CLI/Worker] --> Directus
    Translate --> API[翻译 API，可选]
```

本地阶段没有以下组件：

- Cloudflare Pages；
- CDN 和云对象存储；
- 自动 Build Dispatcher；
- Staging/Production 环境；
- Redis 或消息队列；
- 邮件服务。

`services/build-dispatcher/` 只是为未来保留边界。当前内容变化后手动执行 Astro 的开发或构建命令即可。

## 3. 数据库基础概念

### 3.1 MySQL Server、Database 和 Table

这三个名词不是一回事：

- **MySQL Server**：正在 Windows 中运行的程序，本机服务名是 `MySQL84`。
- **Database/Schema**：Server 内的一个独立数据空间，例如以后创建的 `madproducer_dev`。
- **Table**：Database 中一种实体的表，例如 `articles`、`contests`。
- **Row**：表中的一条记录，例如一篇具体文章。
- **Column**：记录的一个字段，例如标题、发布时间。

一个 MySQL Server 可以同时放多个 Database。我们会保留两个：

| Database                     | 用途                             | 是否允许清空重建 |
| ---------------------------- | -------------------------------- | ---------------: |
| `madproducer_dev`            | Directus 和 Astro 的日常开发数据 |             谨慎 |
| `madproducer_migration_test` | 反复测试完整迁移                 |               是 |

不会使用 WordPress 原数据库名，也不会把 `all.sql` 整体恢复进去。

### 3.2 关系和外键

WordPress 常把信息拆在 `posts` 和 `postmeta` 中，通过字符串 key 拼起来。新结构会显式表达关系：

```text
articles.author_id -> authors.id
contest_organizations.contest_id -> contests.id
contest_organizations.organization_id -> organizations.id
```

这里的箭头就是“这一列引用另一张表的主键”。MySQL 的外键可以阻止不存在的作者被误关联，也能让迁移错误更早暴露。

### 3.3 索引和唯一约束

- **索引**类似书的目录，让 MySQL 更快找到指定 slug 或发布时间。
- **唯一约束**用于阻止不应重复的数据，例如同一种语言下不能出现两个完全相同的文章 slug。
- 索引不是“越多越好”；它会增加写入和维护成本，只为真实查询建立。

### 3.4 Schema 和数据迁移

- **Schema migration**：改变表结构，例如新增 `published_at` 字段。
- **Legacy data migration**：把旧 WordPress 文章转换成新 `articles` 记录。

两者必须分开。Directus 的 Schema snapshot 管结构，`tools/migration` 管旧数据，不能用同一个脚本混在一起。

## 4. Directus 到底负责什么

Directus 连接 MySQL 后：

- 一张业务表通常显示成一个 Collection；
- 一列显示成一个 Field；
- 外键关系显示成可选择的关联字段；
- 管理员在 Studio 编辑内容；
- Astro 和迁移工具通过 Directus API 读取或写入数据。

Directus 不“拥有”数据。即使将来替换 Directus，数据仍是普通 MySQL 表。但 Directus 还有自己的系统表，用于账号、权限、文件和配置，所以不能让 Astro 页面直接查询 MySQL 来绕过它。

当前约定：具名 CMS 人员都是管理员；Astro、翻译工具和迁移工具使用单独的低权限 token。人的管理员权限不等于所有程序都获得管理员权限。

## 5. Astro 到底负责什么

Astro 负责把内容变成页面：

```text
Directus API response
    -> packages/content 校验并转换
    -> 页面需要的 ViewModel
    -> Astro Layout/Component
    -> HTML/CSS/少量 JavaScript
```

`packages/content` 是重要隔离层。Directus 字段以后即使改变，只需要修改 adapter，不应该让几十个组件一起修改。

本地开发时 Astro 可以在文件或内容变化后重新显示页面；迁移验收时必须额外执行一次完整静态构建，因为开发模式成功不代表所有路由都能构建成功。

## 6. 为什么分成 apps、services、packages、tools

| 目录       | 含义                             | 例子                    |
| ---------- | -------------------------------- | ----------------------- |
| `apps`     | 用户直接使用的应用               | Astro 网站              |
| `services` | 独立运行的后台程序               | Directus、翻译 Worker   |
| `packages` | 被多个应用复用的代码，不单独运行 | UI、i18n、领域类型      |
| `tools`    | 开发或迁移时手动运行的命令       | WordPress ETL           |
| `infra`    | 本机启动和配置说明               | PowerShell/Compose 配置 |
| `docs`     | 设计、决策和操作说明             | ADR、迁移 runbook       |

这不是为了追求目录数量，而是防止依赖混乱。例如 `packages/ui` 不应该读取 MySQL 密码，Astro 组件也不应该直接解析 WordPress shortcode。

## 7. 本地媒体方案

当前不使用云对象存储。Directus 上传文件放在：

```text
.local-data/directus/uploads/
```

该目录是运行数据，已经被 `.gitignore` 排除。迁移器先找出旧内容真正引用的原图，计算 hash 去重，再复制到 Directus 本地存储；不把 6,059 个旧文件无差别全部复制。

未来部署时，只替换 Directus 的 storage adapter 和媒体 URL 生成方式，Article/Media 关系不变。

## 8. 本地翻译方案

首版翻译 Worker 可以先实现成手动命令，不需要长期后台运行：

```text
管理员创建/修改 Article
  -> 手动运行翻译命令
  -> 计算内容 hash
  -> 命中缓存：复用
  -> 未命中：调用翻译 API
  -> 保存为 machine_draft
  -> 管理员在 Directus 审核
```

翻译 API 不由浏览器或 Astro 页面调用。这样不会因为刷新网页重复产生费用，也不会把 API key 暴露给访问者。

## 9. 旧数据迁移如何工作

每次迁移分五步：

1. **Extract**：只读 `legacy/db/all.sql`，提取旧对象。
2. **Normalize**：把 WordPress 字段改成新的领域字段。
3. **Validate**：检查必填字段、关系、slug、HTML 和 shortcode。
4. **Load**：写入 `madproducer_migration_test` 或 `madproducer_dev`。
5. **Reconcile**：输出数量、checksum、错误和旧/新 ID 对照。

迁移器必须可以重复运行。对同一个旧 ID 重跑不能生成第二篇重复文章；它应通过 `LegacyIdMap` 找到并更新同一对象。

第一次只选代表样本：

- 3—5 篇文章，必须覆盖普通正文、Bilibili、表格和中英文；
- 1 个比赛及其主办方、结果文章；
- 1 个组织；
- 少量媒体和 Redirect。

样本跑通两次且结果一致后，才扩展到全量。

## 10. 当前实施顺序

### Step 1：工程初始化

- 状态：已完成；
- 已创建 pnpm workspace 和精确版本 lockfile；
- 已接入 TypeScript、Astro Check、ESLint、Prettier 和 Vitest；
- 已初始化最小 `zh-CN/en` Astro 页面、Tailwind 和共享 packages；
- Directus 程序包已安装，但尚未 bootstrap 或连接 MySQL；
- 翻译供应商、搜索和复杂 UI 库仍未安装。

### Step 2：数据库与 Directus

- 确认 MySQL 登录方式；
- 创建两个新 Database 和专用低权限账号；
- 安装 Directus，使用本地文件存储；
- 建立 Article、ArticleTranslation、Author、Language 最小 Schema；
- 导出第一份 Schema snapshot。

### Step 3：最小纵向链路

- 在 Directus 手工录入一篇中英文测试文章；
- `packages/content` 读取并校验；
- Astro 生成 `/articles/...` 和 `/en/articles/...`；
- 验证语言切换、404、canonical 和 hreflang。

### Step 4：样本迁移

- 实现只读提取器和领域 DTO；
- 导入固定样本；
- 实现 shortcode 转换和自动对账；
- 重复运行证明幂等。

### Step 5：扩展完整 Core

- 按 Article → Media → Organization → Contest → Page/FAQ/Download → Navigation/Redirect 的顺序扩展；
- 加入文章翻译缓存和人工审核；
- 最后执行全量迁移。

## 11. 当前不要做的事情

- 不创建正式生产数据库；
- 不把 MySQL 3306 端口开放到公网或整个局域网；
- 不先搭 Cloudflare Pages 或自动部署；
- 不恢复完整 WordPress SQL；
- 不导入用户密码、团队资料或订阅者；
- 不在 Directus 中一次性建立最终所有 Collection；
- 不在样本链路验证前安装大量组件库和自动化服务。
