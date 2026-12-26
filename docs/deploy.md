# 部署服务器到 Cloudflare

服务器（`apps/api`）跑在 Cloudflare Workers 上，数据存在 D1 数据库里。命令都在仓库根目录运行。

## 开始之前

- **要用 Workers 付费版（每月 5 美元起）。** 注册和登录要给密码加密，2026-12-25 在线上测得每次用 67–207 毫秒 CPU，而[免费版每次请求只给 10 毫秒](https://developers.cloudflare.com/workers/platform/limits/)。
- 登录 Cloudflare：`pnpm --filter @fitplan/api exec wrangler login`

## 第一次部署

已在 2026-12-25 全部完成，下面的步骤留作记录。更新服务器看「以后更新」。

1. 建数据库（`enam` 是北美东部）。问要不要自动写进配置时选 No，把返回的 id 填进 `apps/api/wrangler.jsonc` 的 `database_id`。**不要动 `preview_database_id`**，改了本机的测试数据就看不到了。

   ```bash
   pnpm --filter @fitplan/api exec wrangler d1 create fitplan --location enam
   ```

2. 建表，再导入食物数据（约写入 8.2 万行）：

   ```bash
   pnpm --filter @fitplan/api db:migrate:remote
   ```

   ```bash
   pnpm --filter @fitplan/api food:import -- --dir .. --remote
   ```

3. 设置密钥。第一条随机生成登录密钥，不会显示出来；第二条运行后粘贴 DeepSeek 的 API key。不要把 `.dev.vars` 传上去，里面的 `ENVIRONMENT=development` 只能在本机用。

   ```bash
   openssl rand -base64 32 | pnpm --filter @fitplan/api exec wrangler secret put BETTER_AUTH_SECRET
   ```

   ```bash
   pnpm --filter @fitplan/api exec wrangler secret put DEEPSEEK_API_KEY
   ```

4. 告诉服务器自己的网址：`https://fitplan-api.<你的子域名>.workers.dev`（子域名在 Cloudflare 后台的 Workers & Pages 页面）。网址里有账号的名字，而仓库是公开的，所以和密钥放在一起，不写进代码。运行后粘贴网址：

   ```bash
   pnpm --filter @fitplan/api exec wrangler secret put BETTER_AUTH_URL
   ```

5. 部署。要写 `run deploy`，因为 `pnpm deploy` 是 pnpm 自己的另一个命令。

   ```bash
   pnpm --filter @fitplan/api run deploy
   ```

6. 检查：打开 `<服务器网址>/health` 应该看到 `{"ok":true}`；生成邀请码，注册一个账号，再到后台的日志里看注册和登录用了多少 CPU 时间。

   ```bash
   pnpm --filter @fitplan/api invite:create -- --uses 10 --remote
   ```

## 以后更新

先运行 `db:migrate:remote`，再运行 `run deploy`。`wrangler rollback` 只能退回代码，数据库不会跟着退。数据库可以用 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 恢复到付费版 30 天内的任意时间。

语音输入用的是 Cloudflare 自己的 AI（`wrangler.jsonc` 里的 `ai`），不用另外设密钥，按录音时长算进 Cloudflare 的账单。

## 手机 App

- Expo Go 只能连本机的开发服务器，连不了正式服务器：正式环境不信任 `exp://` 来源（`apps/api/src/auth.ts`）。试用的人要装打包好的 App。
- 服务器网址在打包时写进 App（`EXPO_PUBLIC_API_URL`），以后换网址要重新打包。
