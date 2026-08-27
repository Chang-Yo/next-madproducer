# MAD Producer 新站架构设计

> 状态：Architecture Baseline v0.1  
> 日期：2026-08-27（Asia/Shanghai）  
> 输入：[旧站探索与迁移建议](./MIGRATION_ANALYSIS.md)  
> 目标：先建立可重复的工程、内容和迁移流程，再完成全量替站。

## 1. 决策基线

### 1.1 已确定

| 范围     | 决策                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------- |
| Web      | Astro `7.2.8`、TypeScript `6.0.3`、Tailwind CSS `4.3.3`；2027-02-27 复核 TypeScript 7 工具链支持        |
| CMS      | Directus `12.3.1`，自托管，固定镜像版本与摘要                                                           |
| Database | MySQL `8.4 LTS`，新建 Schema，不恢复 WordPress 原库                                                     |
| 语言     | 仅 `zh-CN` 和 `en`；中文路由无前缀，英文路由使用 `/en/`                                                 |
| 界面翻译 | 主题、导航、按钮、状态和提示使用版本库内 i18n 资源，不调用翻译 API                                      |
| 内容翻译 | 仅 `Article`（含旧 WordPress `post`）的 title/excerpt/body/SEO 可以调用翻译 API；结果持久缓存并人工确认 |
| CMS 权限 | 所有获准登录 Studio 的具名人员均为 Administrator；公共读取和机器账号仍使用最小权限                      |
| 首版范围 | 文章、比赛、组织、作者、页面、FAQ、下载、表格、Bilibili、搜索、SEO、Redirect                            |
| 首版不做 | 团队资料、邮件订阅/退订/发送、通用页面搭建器、评论、电商、PWA、文章翻译以外的 AI 生成                   |
| 迁移重点 | 先打通 Schema、样本导入、构建、对账、发布和回滚，再导入全量数据                                         |

### 1.2 实施前仍需决定

- 生产托管平台、容器运行环境和构建平台；
- 对象存储与 CDN 供应商；
- 翻译 API 供应商、模型、成本上限和数据处理条款；
- 正式域名、旧域名、镜像域名及最终 URL 对照表；
- Directus Open Innovation Grant 运营主体资格与年度续期负责人；
- 中国大陆访问、备案、数据区域和跨境 API 要求。

这些选择影响部署适配器和运维配置，但不应进入领域模型或页面组件。

## 2. 架构目标与非目标

### 2.1 目标

1. 公共网站在 CMS 或 MySQL 短时不可用时仍可访问。
2. 内容模型独立于 WordPress，也不让前台直接依赖 Directus 返回结构。
3. 中文和英文的路由、SEO、内容状态与回退规则明确可测试。
4. 翻译 API 不出现在访客请求链路，重复内容不重复计费，机器译文不会自动发布。
5. Schema、迁移脚本和环境配置可版本化、可审查、可重复执行。
6. 首版保持少量服务和较低运维复杂度，同时给未来内容类型留出扩展边界。

### 2.2 非目标

- 不复制 WordPress 插件、shortcode、主题 module 或 `postmeta` 模型；
- 不把 Directus 当作页面实时渲染依赖；
- 不在首轮引入 Redis、消息中间件、微服务网格或 Kubernetes；
- 不为团队页、订阅功能预建空表；
- 不在本设计中绑定尚未确认的云厂商。

## 3. 总体架构

```mermaid
flowchart LR
    Editor[CMS 管理员] --> Studio[Directus Studio / API]
    Studio --> DB[(MySQL 8.4 LTS)]
    Studio --> Media[(对象存储)]
    Studio -->|publish webhook| Build[构建调度器]
    Build --> Web[Astro 构建]
    Web --> CDN[静态站点 / CDN]
    Visitor[访客] --> CDN
    Preview[受保护预览] --> Studio
    Worker[文章翻译 Worker] --> Studio
    Worker --> Translate[翻译 API]
    Migration[旧站 ETL] --> Studio
    Migration --> Media
```

### 3.1 运行组件

| 组件               | 职责                                                  |           是否在访客请求链路 |
| ------------------ | ----------------------------------------------------- | ---------------------------: |
| Astro Web          | 路由、页面组合、SEO、静态搜索索引、受保护预览         | 静态页面是；CMS 数据读取不是 |
| Directus           | 内容编辑、媒体元数据、工作状态、发布事件、Schema 管理 |                           否 |
| MySQL 8.4          | 内容、关系、翻译缓存、Redirect 和迁移映射             |                           否 |
| 对象存储/CDN       | 原始媒体、派生图片和静态构建产物                      |                           是 |
| Build Dispatcher   | 校验 Webhook、去重/合并事件、触发 Astro 构建          |                           否 |
| Translation Worker | Article 翻译、缓存、失败重试和审计                    |                           否 |
| Legacy ETL         | 只读抽取 WordPress、转换、导入、对账                  |           否；迁移完成后停用 |

### 3.2 关键边界

- 公共页面读取构建产物，不从浏览器直连 Directus。
- Astro 只能通过 `content adapter` 获取领域对象，页面组件不能散写 Directus 查询。
- Directus 不直接调用第三方翻译 API；它创建/触发任务，由独立 Worker 执行。
- MySQL 不保存媒体二进制，只保存 Directus 文件元数据和对象存储 key。
- 旧 WordPress 数据只进入 ETL，不允许旧表成为新系统的运行时依赖。

## 4. 代码库结构

建议使用单仓库。首轮可以共用一个 `package.json` workspace，但保持以下逻辑边界：

```text
apps/
  web/                     Astro 公共站与预览路由
services/
  directus/                Compose、扩展、Schema snapshot、seed
  translation-worker/      Article 翻译与缓存
  build-dispatcher/         Webhook 校验、去重和构建触发
packages/
  ui/                      设计 token、基础组件、内容展示组件
  i18n/                    zh-CN/en 界面资源、locale 与 route helper
  content/                 领域类型、Directus adapter、内容校验
  config/                  共享 TypeScript、lint、format 配置
tools/
  migration/               extract/transform/load/reconcile
infra/
  local/                   本地 Compose
  environments/            环境配置模板；不放 Secret
docs/
  adr/                     架构决策记录
```

依赖方向固定为：`apps/services -> packages`。`packages` 不得反向依赖应用；`packages/content` 暴露领域类型和接口，但不向页面暴露 Directus SDK 类型。

## 5. Web 架构

### 5.1 渲染策略

- 首页、文章、比赛、组织、作者、页面、FAQ、下载和分类页全部预渲染。
- 首版内容规模较小，每次发布执行全量构建；不把实验性增量构建作为上线条件。
- `/preview/*` 为唯一需要按需渲染的内容路由，使用短时签名 token 且禁止索引。
- 若最终平台不支持 Astro 混合渲染，预览单独部署为受保护的小型 Astro 服务，公共站仍保持纯静态。
- 构建失败不能替换当前生产版本；发布产物必须是不可变版本，可一键回滚。

### 5.2 路由合同

首版在迁移前冻结下列路由形状，实际 slug 通过对照表确认：

```text
/                              中文首页
/en/                           英文首页
/articles/{slug}/              中文文章
/en/articles/{slug}/           英文文章
/contests/{slug}/              中文比赛
/en/contests/{slug}/           英文比赛
/organizations/{slug}/         中文组织
/en/organizations/{slug}/      英文组织
/authors/{slug}/                作者
/pages/{slug}/                  固定内容页
```

- 每个内容译文拥有 locale 内唯一 slug。
- 中文是默认语言，不出现 `/zh/`、`/zh-cn/` 等第二套公开路径。
- 缺少英文译文时不生成英文详情页，不自动显示中文正文；列表可隐藏该项目或链接回中文页，策略按内容类型固定。
- 每个有效双语页面输出 canonical、hreflang `zh-CN/en/x-default` 和双向语言链接。
- `Redirect.old_path` 全局唯一；已删除的订阅页面/接口使用明确的 `410 Gone`，不伪装成首页 301。

### 5.3 页面与组件层

```text
Route
  -> Page Query（content adapter）
  -> Page ViewModel（locale、SEO、navigation）
  -> Layout
  -> Domain Components
  -> UI primitives
```

- `ui` 只关心展示，不读取 CMS、不访问环境变量。
- 领域组件包括 `ArticleCard`、`ContestStatus`、`OrganizationCard`、`BilibiliEmbed`、`DataTable`、`DownloadLink`。
- 页面组合使用固定模板，不引入通用拖拽页面搭建器。
- 富内容只允许白名单 block；导入时清理 HTML、事件属性、未知 iframe 和未识别 shortcode。
- Bilibili block 保存 provider、video ID、part、canonical URL 和缓存标题；页面加载播放器前先显示轻量占位，避免首屏加载第三方脚本。

### 5.4 静态搜索

- 构建时从已发布的当前 locale 内容生成独立的中英文索引。
- 索引只含 title、excerpt、分类、类型、URL 和必要正文摘要，不含草稿或内部字段。
- 搜索实现封装在 adapter 中；首版选择客户端索引库时不影响内容模型和页面路由。

## 6. i18n 与文章翻译

### 6.1 界面 i18n

```text
packages/i18n/locales/zh-CN.json
packages/i18n/locales/en.json
```

- key 使用语义名，例如 `nav.contests`、`article.readMore`，不使用中文原文作为 key。
- 两个资源必须具有完全相同的 key；CI 对缺失、多余和空值失败。
- 日期、数字、时区和复数通过 `Intl` 统一格式化。
- 界面文案不写进 Directus，不从 TranslatePress 字符串词典导入，也不调用翻译 API。

### 6.2 内容翻译状态

`ArticleTranslation.translation_status` 使用：

```text
source -> machine_draft -> reviewed -> published
                     \-> rejected
```

- 中文或英文都可作为 Article 的源语言，但一个版本必须明确标记 `source_locale`。
- 机器译文只写入 draft，管理员确认后才允许 published。
- 人工修改过的目标译文设置 `manually_edited=true`；后续源文变化只能创建新草稿，不能覆盖现有已发布译文。

### 6.3 缓存与任务流程

1. 管理员显式执行“生成译文”，或迁移器为缺失译文创建任务；普通自动保存不触发 API。
2. 将 title、excerpt、body、SEO 规范化为稳定 JSON，计算 `source_hash`。
3. 以 `(source_hash, source_locale, target_locale, provider, model, prompt_version, glossary_version)` 查询 `translation_cache`。
4. 命中成功结果时复制为新的机器草稿；未命中时创建唯一 pending 记录。
5. Worker 领取任务、调用供应商、校验字段和 HTML/block 结构、保存原始响应摘要及处理结果。
6. 失败任务按指数退避重试，达到上限后进入 `failed`，不得阻塞源语言发布。
7. 管理员审阅并发布，Directus 再触发站点构建。

缓存使用内容寻址，不设置按时间过期；源内容、模型、prompt 或术语表任一变化都会产生新 key。翻译 API key 只存在于 Worker Secret 中，浏览器、Astro 静态产物和 Directus内容字段不得包含该 key。

### 6.4 供应商适配

Worker 依赖内部 `TranslationProvider` 接口：输入是结构化 Article payload，输出是同结构目标语言 payload和用量信息。供应商错误码、token 用量和成本统一归一化，避免把 DeepSeek 或其他供应商字段写进 Article 模型。

首版设置三层预算控制：单篇最大字符/token、单次任务成本上限、每月全局预算告警。超过限制时任务失败并等待人工处理，不自动截断正文。

## 7. CMS 与数据架构

### 7.1 核心领域

| 聚合              | 核心关系                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| Article           | translations、author、categories/tags、hero media、content blocks、source/result contest relations |
| Contest           | translations、venue、organizations、source/result articles、facts                                  |
| Organization      | translations、type、links、contests                                                                |
| Author            | display name、bio、avatar、legacy ID；与 Directus 登录账号分离                                     |
| Page/FAQ/Download | translations、media、固定模板所需字段                                                              |
| Media             | object key、mime、size、hash、alt、credit/license、legacy attachment ID                            |
| Navigation        | locale、树形 item、内部 route 或外部 URL                                                           |
| Redirect          | old path、new path/410、状态码、来源                                                               |
| LegacyIdMap       | source type/ID、新 ID、checksum、迁移版本                                                          |
| TranslationCache  | 内容 hash、翻译配置版本、结果、状态、重试和用量                                                    |

首版明确不创建 `PersonProfile`、`TeamMember`、`Subscriber`、`Topic`、`Subscription`、`Campaign` 等集合。

### 7.2 通用约束

- 所有业务主键使用与旧 WordPress ID 无关的新 ID；旧 ID 只进 `LegacyIdMap`。
- 可翻译实体采用实体表 + `*_translations`，唯一键为 `(entity_id, locale)`。
- slug 唯一范围为 `(content_type, locale, slug)`；大小写和尾斜杠先规范化。
- 内容状态统一使用 `draft / in_review / published / archived`，不映射 WordPress 数字或插件状态。
- 时间以 UTC 保存，比赛额外保留明确时区；前台按 locale 和业务时区显示。
- JSON 只用于有版本化 Schema 的内容 block、供应商原始摘要或不可检索配置；业务关系必须使用外键。
- 删除默认使用受控归档；Redirect、LegacyIdMap 和迁移审计记录禁止级联误删。

### 7.3 内容 blocks

首版允许以下白名单：

- `rich_text`
- `heading`
- `image`
- `bilibili_embed`
- `data_table`
- `callout`
- `download_link`

使用 Directus Builder/M2A 维护有序 blocks；每种 block 有独立 Schema。不要建立任意 HTML/JS block。旧 shortcode 在 ETL 中转换成这些类型，无法识别的内容进入错误报告并阻止该文章自动发布。

### 7.4 Directus 账号与权限

| 身份               | 权限                                                                     |
| ------------------ | ------------------------------------------------------------------------ |
| CMS 人员           | 独立账号，全部 Administrator；禁止共享账号                               |
| Build Reader       | 只读已发布内容和必需媒体元数据                                           |
| Preview Reader     | 短时读取指定草稿；只供受保护预览服务                                     |
| Translation Worker | 读取 Article，写 ArticleTranslation/TranslationCache，不可改 Schema/权限 |
| Migration Loader   | 仅迁移窗口启用；限定业务集合，迁移结束即撤销                             |
| Public role        | 默认无 Directus 数据权限；公共内容由静态站提供                           |

“CMS 默认管理员”只适用于具名内部人员，不适用于 token、Webhook 或服务账号。所有管理员启用 MFA、审计日志和独立凭据；团队扩大或出现外部协作者前必须拆分角色。

### 7.5 Schema 变更

1. 只在开发环境通过 Directus 修改模型。
2. 导出可审查的 Schema snapshot/diff，并与 adapter 类型变化一起提交 PR。
3. CI 在空 MySQL 8.4 实例应用 snapshot、seed 和构建测试。
4. 先应用到预发布并运行 smoke/contract tests。
5. 生产在备份后应用；禁止直接在生产 Studio 手工改 Schema。

## 8. 发布、预览与缓存

### 8.1 发布链路

```text
管理员发布内容
  -> Directus Webhook（事件 ID + revision + secret）
  -> Build Dispatcher 校验、去重、30—60 秒合并
  -> Astro 全量构建
  -> 路由/链接/SEO/索引检查
  -> 上传不可变产物
  -> 原子切换当前版本
```

- 同一 revision 重复通知只能触发一次有效构建。
- 构建期间的新发布进入下一批，不能并发覆盖产物。
- 失败只产生告警，不删除上一版站点。
- 内容紧急撤回走高优先级构建，但仍保留审计和回滚记录。

### 8.2 预览

- Directus 生成包含内容 ID、locale、revision、过期时间的签名 URL。
- 预览服务验证签名后使用 `Preview Reader` 拉取指定版本。
- 页面返回 `noindex, nofollow` 和禁止公共缓存的响应头。
- URL 短时有效，不能携带长期 Directus token。

### 8.3 缓存层次

| 层                | 内容                              | 失效方式                                    |
| ----------------- | --------------------------------- | ------------------------------------------- |
| CDN               | HTML、JS、CSS、搜索索引、派生媒体 | 新构建版本或文件 hash                       |
| Astro build       | 单次构建内的 CMS 查询             | 构建结束即释放                              |
| TranslationCache  | Article 翻译结果                  | 内容/模型/prompt/术语版本变化产生新 key     |
| Bilibili metadata | 标题等非关键展示数据              | 手工/Worker 刷新；播放器 URL 不缓存鉴权信息 |

## 9. 环境与部署

### 9.1 环境隔离

| 环境       | 用途                       | 数据规则                                    |
| ---------- | -------------------------- | ------------------------------------------- |
| Local      | 开发、Schema、迁移样本     | Compose；匿名/样本数据，禁止复制生产 Secret |
| Staging    | 全链路、迁移演练、内容验收 | 独立 DB/bucket/Directus；可用脱敏生产快照   |
| Production | 正式编辑与发布             | 独立账号、网络、DB、bucket、Secret          |

环境之间不共享 MySQL、对象存储前缀、Directus key 或翻译 API key。配置使用相同变量名，值由各环境 Secret Manager 注入。

### 9.2 网络边界

- MySQL 仅允许 Directus、备份任务和受控迁移任务访问，不暴露公网端口。
- Directus Studio/API 使用 TLS；管理入口加身份保护、速率限制和 IP/设备策略（若平台支持）。
- Translation Worker 仅允许访问 Directus 内部 API 与选定翻译供应商。
- Build Reader token 只注入构建环境，不写入浏览器 bundle 或构建日志。
- 上传媒体默认私有源站，经受控 CDN URL 提供；敏感归档不进入 Directus media。

### 9.3 备份与恢复目标

首版目标：MySQL `RPO <= 1 小时`、`RTO <= 4 小时`；对象存储开启版本化。

- MySQL 每日完整备份 + 持续/定时 binlog 归档；
- Directus Schema snapshot 和配置随代码版本保存；
- 对象存储清单与 DB 文件记录定期对账；
- 每季度在隔离环境完成一次真实恢复演练；
- 部署前备份不能替代日常备份，未验证恢复的备份不算完成。

具体实现取决于托管平台；如果平台无法达到目标，需要在 ADR 中记录降级方案。

## 10. CI/CD 与质量门

### 10.1 Pull Request

- 安装锁定依赖；
- format、lint、TypeScript typecheck；
- i18n key 完整性检查；
- 内容 block 和 adapter 单元测试；
- 在临时 MySQL 8.4 应用 Directus Schema snapshot；
- 使用固定 fixture 运行迁移 dry-run 和数量/checksum 对账；
- 构建全部静态路由并检查 broken links、重复 slug、canonical/hreflang；
- 扫描 Secret、依赖漏洞和意外的大文件。

### 10.2 合并与发布

1. 构建带 commit SHA 的不可变 Web/Directus/Worker 产物。
2. 自动部署预发布、应用 Schema、运行 smoke tests。
3. 需要 Schema/数据变更时人工批准生产发布。
4. 先备份，再执行向前兼容的 Schema 变更，然后部署服务。
5. 验证 health、核心页面、Directus 登录、预览、发布 Webhook 和一次缓存命中的翻译任务。
6. 失败自动保持或恢复上一版应用；数据库变更使用预先验证的 forward-fix/restore 方案，不执行破坏性自动回滚。

### 10.3 测试分层

| 层        | 必测内容                                                                   |
| --------- | -------------------------------------------------------------------------- |
| Unit      | locale/route helper、translation hash、HTML 清理、shortcode 转换、状态计算 |
| Contract  | Directus 返回数据到领域对象；缺字段和未知 block 必须显式失败               |
| Migration | 数量、关系、checksum、幂等、重复执行、错误报告                             |
| Build     | 全路由生成、无草稿泄漏、搜索索引分语言、SEO 链接                           |
| E2E       | 首页→列表→详情、语言切换、Bilibili 占位、404/301/410、CMS 预览             |
| Recovery  | 数据库恢复、对象存储版本恢复、静态站回滚                                   |

## 11. 旧站迁移架构

```text
db/all.sql + uploads
  -> Extract（只读、固定 checksum）
  -> Normalize（领域 DTO、无 WordPress 运行时语义）
  -> Validate（Schema、引用、短码、URL、敏感字段）
  -> Load（幂等 upsert + LegacyIdMap）
  -> Reconcile（数量、关系、媒体、路由、双语、错误清单）
```

### 11.1 迁移包

- 原始 SQL 和完整 uploads 始终视为受限输入，不进普通代码仓库。
- 中间 DTO 使用版本化 JSON Schema，便于复查且不含密码哈希、Secret、SMTP 配置或订阅者数据。
- 团队资料与邮件个人数据另行加密归档，不进入 DTO、Directus、预发布或开发环境。
- 每次运行生成 manifest：输入 checksum、转换器版本、对象数量、warning/error 和输出 checksum。

### 11.2 幂等与失败策略

- 每个对象通过 `(source_type, legacy_id)` 定位，重复运行执行可预测 upsert。
- 关系只能引用已经写入 `LegacyIdMap` 的对象；孤儿关系进入错误报告。
- 未识别 shortcode、危险 HTML、缺失媒体或 slug 冲突会阻止单个对象发布，但不隐藏错误继续上线。
- 首轮先跑代表样本；全量迁移至少在预发布完整重复两次且输出一致。

### 11.3 切换

1. 冻结 URL/Redirect 合同和内容模型。
2. 完成预发布全量演练、内容验收、性能和恢复测试。
3. 旧站短期内容冻结，执行最终增量抽取。
4. 构建最终静态产物并抽样比对旧站。
5. 降低 DNS TTL、切换流量、监控 404/5xx/构建和外部嵌入。
6. 保留只读旧站和可恢复快照一段确认期；确认后关闭旧运行时，不删除受控归档前先执行留存决策。

## 12. 可观测性与运维

首版至少采集：

- Web：构建耗时/失败、产物版本、404/410、Core Web Vitals；
- Directus：登录失败、管理员操作审计、API 5xx、Webhook 失败；
- MySQL：连接、慢查询、容量、备份/binlog 状态；
- Translation Worker：pending/failed 数、重试、缓存命中率、token/字符和估算成本；
- Migration：每类对象数量、error/warning、未识别 shortcode、孤儿媒体；
- 外部依赖：Bilibili iframe/链接失败率和翻译 API 可用性。

告警必须携带环境、服务、版本、关联内容/任务 ID 和可执行 runbook 链接，不能在日志中输出正文、token 或个人数据。

## 13. 分阶段实施

### Phase 0：工程基线

- 建立 workspace、目录边界、lockfile、CI、本地 Compose 和环境变量模板；
- 建立 ADR、编码规范、错误/日志约定；
- 确认 Directus Grant、托管、对象存储、翻译供应商和域名责任人。

退出条件：新成员可从空环境一条命令启动 Web、Directus、MySQL，并通过基础 CI。

### Phase 1：框架纵切

- 创建最小 Directus Schema、snapshot 和 seed；
- 实现 content adapter、`zh-CN/en` 路由、布局、导航、SEO 和设计 token；
- 用 3—5 篇文章及各 1 个比赛/组织生成静态站；
- 打通发布 Webhook、不可变部署、预览和回滚。

退出条件：同一固定输入在 Local/Staging 重复产生一致站点，发布失败不影响当前版本。

### Phase 2：领域与翻译

- 完成 Core collections、blocks、权限和 service accounts；
- 实现 Article translation cache/worker、人工确认和预算控制；
- 完成搜索、Bilibili、Redirect、RSS/Sitemap。

退出条件：Article 翻译重复执行命中缓存，机器译文无法绕过人工确认发布。

### Phase 3：迁移演练

- 完成 ETL、媒体去重、shortcode 转换、Redirect 生成和自动对账；
- 在 Staging 全量运行两次，处理所有阻断错误；
- 完成内容、SEO、性能、安全和恢复验收。

退出条件：两次全量结果 checksum/数量一致，未识别 shortcode 为 0，所有关键旧 URL 有 200/301/410 结论。

### Phase 4：生产切换

- 内容冻结、最终增量导入、最终构建、DNS 切换；
- 观察并处理 404、构建、CMS 和外部依赖告警；
- 完成旧站只读归档和回滚窗口。

退出条件：连续观察期内无阻断问题，恢复演练和业务验收签字完成。

## 14. 首批 ADR

实施前创建并批准：

1. `ADR-001`：Astro 静态优先与预览部署方式；
2. `ADR-002`：Directus MSCL/OIG 资格、续期与替代预案；
3. `ADR-003`：MySQL 8.4 LTS、备份和恢复目标；
4. `ADR-004`：内容 blocks 与 HTML 清理策略；
5. `ADR-005`：双语路由和缺译文行为；
6. `ADR-006`：翻译供应商、缓存 key、预算和数据处理；
7. `ADR-007`：对象存储/CDN 与媒体派生策略；
8. `ADR-008`：构建 Webhook、原子发布和回滚；
9. `ADR-009`：旧 URL Redirect/410 合同；
10. `ADR-010`：生产托管、网络边界与 Secret 管理。

## 15. 架构验收标准

首轮架构可以进入全量迁移的最低标准：

- 空 MySQL 8.4 能自动应用 Directus Schema 并生成一致 seed；
- Web 不引用 Directus SDK 类型，所有内容经过 adapter 和运行时校验；
- 公共页面在 Directus/MySQL 停机时仍由 CDN 正常提供；
- 两种界面语言 key 完整，路由和 hreflang 自动测试通过；
- 翻译 API 只由 Worker 调用，重复请求可证明命中缓存，机器译文默认不可发布；
- CMS 人员为独立管理员账号，所有机器 token 权限更小且可撤销；
- 样本迁移可重复、可对账、可回滚，不包含团队或订阅数据；
- 发布失败保留上一版，数据库和对象存储完成一次真实恢复；
- 尚未决定的供应商选择均有 ADR，不以隐式假设散落在代码中。
