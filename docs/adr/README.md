# ADR：架构决策记录

ADR（Architecture Decision Record）用于记录“为什么做这个选择”，避免几个月后只剩代码而不知道原始原因。

每个决策使用一个 Markdown 文件：

```text
0001-use-astro-static-first.md
0002-use-directus-with-mysql.md
```

建议模板：

```markdown
# 决策标题

- 状态：Proposed / Accepted / Superseded
- 日期：YYYY-MM-DD

## 背景

需要解决什么问题，有哪些事实和限制。

## 决策

最终选择是什么。

## 后果

获得什么、放弃什么、以后需要注意什么。
```

ADR 只记录重要且难以逆转的选择。普通文件命名、组件颜色等不需要 ADR。

