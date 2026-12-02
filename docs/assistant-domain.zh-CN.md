# AI 助手：把服务地址换成 assistant.topbuilderhome.com

生产助手已于 2026-12-01 迁至 `https://assistant.topbuilderhome.com`。域名绑定由持有 `topbuilderhome.com` 的 Cloudflare 账号管理。下文保留迁移前的情况和操作步骤。

AI 助手背后的小服务目前的地址是 `https://topbuilder-assistant.<你的子域名>.workers.dev`。这个子域名是你个人的名字，访客的浏览器每次提问都会请求这个地址，公开仓库里也能看到。这份文档说明怎么把它换成网站自己的域名 `assistant.topbuilderhome.com`，或者至少换掉里面的个人名字。

你需要做的只是在 Cloudflare 后台点几下，代码和发布由 Claude 完成。步骤按 Cloudflare 官方文档核对，核对日期：2026-11-30。后台界面可能显示中文，按钮位置相同。

## 现在的情况

- 助手服务在旧地址上正常运行，网站上的助手一切正常。
- Claude 已经试过让自动部署把 `assistant.topbuilderhome.com` 绑到服务上，Cloudflare 回复：
  `The zone "topbuilderhome.com" does not exist on your account. [code: 10083]`
  意思是：部署用的那个 Cloudflare 账号（服务所在的账号）里没有这个域名。
- 这个域名是在 Cloudflare 注册的，DNS 也在 Cloudflare 上。所以最可能的情况是：**域名在你的另一个 Cloudflare 账号里**。也有可能就在同一个账号，只是部署令牌看不到它。下面第 1 步可以一下分辨出来。

## 先选路线

| 情况 | 做什么 | 你要花的时间 | 最终地址 |
| --- | --- | --- | --- |
| 第 1 步成功 | 只做第 1 步 | 约 1 分钟 | `https://assistant.topbuilderhome.com` |
| 第 1 步失败，想用网站自己的域名（推荐） | 方案 A | 约 10 分钟 | `https://assistant.topbuilderhome.com` |
| 第 1 步失败，只想尽快去掉个人名字 | 方案 B | 约 1 分钟 | `https://topbuilder-assistant.<新名字>.workers.dev` |

## 第 1 步：在服务所在的账号里加自定义域名

登录**服务所在的那个 Cloudflare 账号**。认法：打开 Workers & Pages 页面，右侧 **Account Details** 里的 **Your subdomain** 是你名字的那个，列表里有 **topbuilder-assistant**。

1. 打开 Workers & Pages 页面：<https://dash.cloudflare.com/?to=/:account/workers-and-pages>
2. 点 **topbuilder-assistant**。
3. 依次点 **Settings** → **Domains & Routes** → **Add** → **Custom Domain**。
4. 填 `assistant.topbuilderhome.com`。
5. 点 **Add Custom Domain**。

结果分两种：

- **成功**：列表里出现 `assistant.topbuilderhome.com`。Cloudflare 会自动建好 DNS 记录和证书，通常几分钟内生效。在对话里回复 Claude："第 1 步成功"。
- **失败**：提示域名不在这个账号，或者选不到 `topbuilderhome.com`。说明域名在另一个账号，请走下面的方案 A 或方案 B。

如果提示这个主机名已经有 CNAME 记录：到 topbuilderhome.com 的 **DNS** → **Records** 里，删掉名为 `assistant` 的记录再试一次。Cloudflare 不允许在已有 CNAME 记录的主机名上建自定义域名。

第 1 步成功后，Claude 会做这些，不需要你操作：

1. 把网站改成调用新地址并发布。
2. 在线上确认助手能正常回答。
3. 关掉旧的 workers.dev 地址，之后旧地址打不开。
4. 部署配置里不写这个域名，让它只由后台管理。按 Cloudflare 的规则，配置里一旦写了域名，每次自动部署都会用配置覆盖后台的设置；而部署令牌看不到这个域名，写进去反而会失败。

## 方案 A（推荐）：把服务搬到拥有域名的账号

拥有域名的账号，就是你当初买 topbuilderhome.com 时登录的那个：它的首页（**Websites** 或 **Domains** 列表）里能看到 topbuilderhome.com。以下步骤都在**这个账号**里做。

**A1. 打开一次 Workers & Pages。**
打开 <https://dash.cloudflare.com/?to=/:account/workers-and-pages>。如果是第一次进来，Cloudflare 可能让你选一个 workers.dev 子域名：选个中性的名字，比如 `topbuilderhome`，不要用个人名字。服务不会用到它。

**A2. 复制 Account ID。**
在同一页右侧的 **Account Details** 里，点 **Account ID** 旁边的复制按钮。
找不到时：在后台任意页面按 `Ctrl + K`（Mac 是 `Cmd + K`），输入 `Copy account ID`，选中结果即可复制。

**A3. 建一个部署用的令牌。**
1. 打开 Account API tokens 页面：<https://dash.cloudflare.com/?to=/:account/api-tokens>
2. 点 **Create Token**。
3. 在 **Permission policies** 下打开 **Custom** 下拉框，选 **Edit Cloudflare Workers**。
4. 名称随意，例如 `topbuilder-github-deploy`。
5. 账户范围选这个账户。
6. 按提示完成创建，**马上复制**令牌：它只显示这一次。

**A4. 更新 GitHub 里的两条 Secret。**
1. 打开仓库的 Secrets 页面：<https://github.com/Alex-Xi-Chen/TopBuilder/settings/secrets/actions>
2. 在 `CLOUDFLARE_API_TOKEN` 那一行点铅笔图标（更新），粘贴 A3 复制的新令牌，点 **Update secret**。
3. 在 `CLOUDFLARE_ACCOUNT_ID` 那一行同样操作，粘贴 A2 复制的 Account ID。

名称不变，只换内容。换完以后，自动部署就只会发到新账号；旧账号里的服务在 A6 删除之前仍照常运行，网站不受影响。

**A5. 告诉 Claude。**
在对话里回复："方案 A 换好了"。Claude 会：

1. 把服务部署到新账号，地址是 `assistant.topbuilderhome.com`，从一开始就不开 workers.dev 地址。
2. 等证书生效后，把网站改成调用新地址并发布。
3. 在线上确认助手能正常回答，然后通知你可以做 A6。

如果部署时仍提示找不到域名，就在新账号里按第 1 步的方法手动加一次自定义域名，再告诉 Claude。

**A6. 删除旧账号里的旧服务。**
等 Claude 确认网站已经用上新地址，回到**旧账号**：
1. 打开 Workers & Pages，点 **topbuilder-assistant**。
2. 进 **Settings**，拉到最下面，点 **Delete** 并确认。

删除后旧地址就打不开了。也可以顺手在旧账号的 API tokens 页面删掉旧令牌，它已经不再使用。

额度说明：Workers AI 的免费额度（每天 10,000 Neurons）按账号计算。搬过去之后用的是新账号的额度，数量相同，同样不用绑卡。

## 方案 B（最快）：只改 workers.dev 子域名

在**服务所在的账号**里：

1. 打开 Workers & Pages 页面：<https://dash.cloudflare.com/?to=/:account/workers-and-pages>
2. 在 **Your subdomain** 旁边点 **Change**。
3. 填一个不含个人信息的新名字，例如 `topbuilder`。如果已被占用，换一个。
4. 在对话里把新名字告诉 Claude。子域名本来就是公开地址的一部分，可以直接发。

Claude 会把网站改成调用 `https://topbuilder-assistant.<新名字>.workers.dev` 并确认能用。

注意：

- 从你改名到 Claude 更新网站之间的几分钟里，助手只能用站内指南回答，面板上会提示 AI 模型暂时不可用。
- 改名对这个账号里所有的 Worker 都生效；目前这个账号里只有这一个服务。
- 地址里仍然是 workers.dev，只是不再有你的名字。

## 怎么确认已经换好

- 打开 <https://topbuilderhome.com>，点右下角的 **Ask the assistant**，问一个问题，例如 `How long does a kitchen remodel take?`。回答下面没有出现 "The AI model is not available right now" 的提示，就说明在用新地址。
- 第 1 步或方案 A：在浏览器打开 <https://assistant.topbuilderhome.com/health>，看到以 `{"ok":true` 开头的一行字。
- 第 1 步或方案 A 全部完成后：旧的 workers.dev 地址打不开。

## 已经公开过的旧地址

换好以后，有两处还能看到旧地址，但旧地址已经打不开：

| 位置 | 说明 | 建议 |
| --- | --- | --- |
| 公开仓库里的一个旧提交 | 当初写入地址的那次提交 | 不建议改写历史：需要强制覆盖 `main`，Codex 也在往 `main` 提交，容易丢东西 |
| 过去自动部署的日志（Actions） | 公开仓库的运行日志任何人都能看 | 换好后，Claude 可以通过 GitHub 接口删掉这些旧日志。删除不可恢复，需要你明确同意 |

之后新的部署日志里不会再出现你的名字。

## 常见问题

**会不会影响网站本身或公司邮箱？**
不会。自定义域名只给 `assistant.topbuilderhome.com` 新建一条 DNS 记录和一张证书，不改 topbuilderhome.com 和 www 的记录，也不动 Lark 邮箱的 MX 记录。

**切换时助手会不会中断？**
第 1 步和方案 A 不会：新地址确认能用之后，才关掉旧地址。方案 B 会有几分钟只用指南回答。

**要不要给部署令牌加 DNS 权限，好让自动部署自己绑域名？**
不要。令牌只需要 **Edit Cloudflare Workers** 模板的权限。加上 DNS 编辑权限后，令牌一旦泄露，可能被人用来改网站的 DNS。域名在后台绑一次就够了。

**令牌能发在聊天里吗？**
不能。令牌只填在 GitHub Secrets 里。Account ID 也不需要发，存进 Secrets 即可。

**出了问题怎么办？**
网站随时可以退回旧地址，只需改 `src/assistant-config.js` 里的一行，Claude 会处理。旧服务在你删除之前会一直正常运行。

## 进度核对清单

- [ ] 已试过第 1 步（成功 / 提示域名不在这个账号）

第 1 步成功时：

- [ ] 已回复 Claude："第 1 步成功"

方案 A：

- [ ] 在拥有域名的账号里打开过 Workers & Pages
- [ ] 已复制该账号的 Account ID
- [ ] 已建 **Edit Cloudflare Workers** 令牌并复制
- [ ] GitHub 里 `CLOUDFLARE_API_TOKEN` 已更新
- [ ] GitHub 里 `CLOUDFLARE_ACCOUNT_ID` 已更新
- [ ] 已回复 Claude："方案 A 换好了"
- [ ] Claude 确认后，已在旧账号删除旧服务

方案 B：

- [ ] 已改 workers.dev 子域名
- [ ] 已把新名字告诉 Claude

## 参考（Cloudflare 官方文档）

- 自定义域名（Custom Domains）：<https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- workers.dev 地址与子域名：<https://developers.cloudflare.com/workers/configuration/routing/workers-dev/>
- 后台设置的域名与部署配置的关系：<https://developers.cloudflare.com/workers/wrangler/deprecations/>
- 查找 Account ID：<https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/>
