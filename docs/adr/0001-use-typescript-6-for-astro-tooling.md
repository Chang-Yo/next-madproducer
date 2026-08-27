# Astro 阶段使用 TypeScript 6

- 状态：Accepted
- 日期：2026-08-27
- 复核日期：2027-02-27

## 背景

TypeScript 7.0.2 已发布并显著提高编译速度，但 7.0 暂无稳定程序化 API。当前 `@astrojs/check` 只声明支持 TypeScript 5/6，`typescript-eslint` 只声明支持 `<6.1`；TypeScript 官方也建议 Astro 等嵌入式语言项目暂时继续使用 TypeScript 6。

本项目处于小规模本地迁移阶段，编译速度不是主要瓶颈；完整的 `.astro` 类型检查和 TypeScript lint 对降低学习、迁移和重构风险更有价值。

## 决策

- 锁定 Astro `7.2.8`；
- 锁定 TypeScript `6.0.3`；
- 本机锁定 Node.js `22.23.2`，兼容 Directus 的原生 `isolated-vm` 依赖；
- 使用 `@astrojs/check 0.9.10`、ESLint `10.9.1`、`eslint-plugin-astro 1.4.0` 和 `typescript-eslint 8.68.0`；Astro 插件采用不强制引入尚未支持 ESLint 10 的 JSX 插件版本；
- 不强制忽略 peer dependency，也不采用 TypeScript 6/7 双编译器方案。

## 后果

目前放弃 TypeScript 7 的编译速度，但获得正式支持的 Astro 模板类型检查和 lint。约六个月后复核；只有相关工具正式支持 TypeScript 7 且完整检查通过，才升级主版本。
