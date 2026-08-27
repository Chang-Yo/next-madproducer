# Directus 本地服务

此包只安装并固定 Directus 版本，不包含数据库密码。实际运行前需要：

1. 创建 `madproducer_dev` 和专用 MySQL 账号；
2. 将 `.env.example` 复制为本机 `.env` 并填写真实值；
3. 执行 `pnpm --filter @madproducer/directus bootstrap` 初始化；
4. 执行 `pnpm directus` 启动 `http://127.0.0.1:8055`。

本轮只安装依赖，不会执行 `bootstrap`，因此不会创建或修改 MySQL 表。
