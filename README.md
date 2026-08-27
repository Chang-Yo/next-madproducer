# MAD Producer 新站工作区

当前阶段只在本机完成新系统搭建和旧站迁移，不部署到 Cloudflare Pages 或公网。

## 先理解四个部分

可以把系统理解成一条加工链：

```text
legacy 旧站数据
    -> tools/migration 转换
    -> MySQL 保存干净的新数据
    -> Directus 提供管理界面和 API
    -> Astro 读取内容并生成网页
```

- **MySQL** 是数据存储。它保存文章、比赛、组织及它们之间的关系，但不会自己提供编辑页面。
- **Directus** 是装在 MySQL 前面的内容管理后台。它把表显示成可编辑的 Collection，并提供 API。Directus 不是另一个数据库。
- **Astro** 是网页工程。它通过我们自己的 `content adapter` 读取 Directus 数据，再生成浏览器能打开的 HTML/CSS/JavaScript。
- **迁移工具** 只负责把 WordPress 的旧结构转换成新结构，不参与新站长期运行。

更完整的本地架构说明见 [docs/architecture-local.md](./docs/architecture-local.md)。原始审计和长期目标架构保存在 [legacy](./legacy/) 中。

## 当前目录

```text
apps/web/                         Astro 前台
services/directus/                Directus 配置、Schema 和本地扩展
services/translation-worker/      文章翻译与缓存
services/build-dispatcher/         未来自动发布使用；本地阶段暂不实现
packages/ui/                      可复用界面组件
packages/i18n/                    zh-CN/en 界面文案和语言工具
packages/content/                 领域类型、校验和 Directus adapter
packages/config/                  共享工程配置
tools/migration/                  旧站抽取、转换、导入和对账
infra/local/                      本机运行配置
docs/adr/                         架构决策记录
legacy/                           原 WordPress、SQL、提取数据和旧报告
```

pnpm workspace、Astro、Directus 和共享检查工具已经初始化。Directus 目前只安装了程序包，尚未连接或修改 MySQL。

## 本机已核验环境

| 工具                | 状态                                                         |
| ------------------- | ------------------------------------------------------------ |
| MySQL Service       | `MySQL84` 正在运行                                           |
| MySQL Server/Client | `8.4.11`，位于 `C:\Program Files\MySQL\MySQL Server 8.4\bin` |
| Node.js             | `22.23.2`                                                    |
| pnpm                | `11.17.0`                                                    |
| Git                 | `2.53.0.windows.2`                                           |
| rg                  | 已安装                                                       |

`mysql.exe` 尚未加入 `PATH`，因此现在应使用完整路径验证：

```powershell
& 'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe' --version
```

这不影响 MySQL 服务运行。以后可以选择将该 `bin` 目录加入用户 `PATH`，也可以继续在脚本中使用明确路径。

## 重要安全规则

1. `legacy/` 包含完整 SQL、账号哈希、旧配置、可能仍有效的密钥和订阅者个人数据，只能作为只读迁移输入。
2. 根目录 `.gitignore` 已排除整个 `legacy/`；初始化 Git 后也要用 `git status` 再确认它没有被追踪。
3. 不把 `legacy/db/all.sql` 直接恢复成新站数据库。迁移器只读取它并输出经过校验的新领域数据。
4. 不在代码、Markdown、日志或命令历史中写 MySQL 密码和 API key；以后使用本机 `.env`，只提交 `.env.example`。
5. 团队资料和邮件订阅数据不进入新站数据库。

## 已锁定的前端工具链

| 工具         |     版本 |
| ------------ | -------: |
| Astro        |  `7.2.8` |
| TypeScript   |  `6.0.3` |
| Tailwind CSS |  `4.3.3` |
| Astro Check  | `0.9.10` |
| ESLint       | `10.9.1` |
| Vitest       | `4.1.11` |

TypeScript 7 暂不使用，原因和复核条件见 [ADR-0001](./docs/adr/0001-use-typescript-6-for-astro-tooling.md)。

Directus 自带的旧扩展构建工具仍要求 TypeScript 5.9.3，因此该版本只安装在 `services/directus` 内部；新站源码统一使用 TypeScript 6.0.3。

## 常用命令

```powershell
# 安装 package.json 中锁定的精确版本
pnpm install

# 启动本地 Astro：http://127.0.0.1:4321
pnpm dev

# 依次执行格式、lint、类型、测试和静态构建检查
pnpm check

# 仅在创建数据库并配置 services/directus/.env 后使用
pnpm directus
```

`pnpm-workspace.yaml` 只允许 `argon2`、`esbuild`、`isolated-vm` 和 `protobufjs` 执行安装脚本；未使用的 Oracle、SQLite 和可选 AI 依赖脚本被明确禁止。

## 推荐的下一步顺序

1. 确认 MySQL 管理账号连接方式，创建 `madproducer_dev` 与可重建的 `madproducer_migration_test` 数据库。
2. 配置 Directus 本地 `.env`，连接 `madproducer_dev`，建立最小 Article Schema。
3. 将 Astro 的示例数据替换成第一篇 Directus 测试文章。
4. 用少量固定样本打通“提取 → 转换 → 导入 → 页面显示 → 对账”。
5. 样本流程可重复后，再设计完整 Schema 和全量迁移。

数据库创建和 Directus bootstrap 会改变本机状态，应在下一步确认连接方式后执行；当前工具链安装不会创建或修改任何 MySQL 数据库。
