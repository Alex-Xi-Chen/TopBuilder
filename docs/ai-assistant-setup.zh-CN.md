# AI 助手：Cloudflare 免费账号设置教程

这份教程帮你完成 AI 助手上线前唯一需要你亲自做的部分：注册一个免费的 Cloudflare 账号，并把两项信息存进 GitHub。全程约 10 分钟，不需要信用卡。

步骤按 Cloudflare 官方文档核对，核对日期：2026-11-29。后台界面可能显示中文，按钮位置相同。

## 为什么选 Cloudflare

| 项目 | 说明 |
| --- | --- |
| 费用 | 免费，不用绑卡 |
| 一个账号做两件事 | 运行助手的小服务（Workers）和免费模型（Workers AI）都在里面 |
| 免费额度 | 模型每天 10,000 Neurons，UTC 零点重置；服务每天 100,000 次请求 |
| 隐私 | 官方写明：对话内容处理完即不留存，也不用于训练模型 |

## 你需要准备

- 一个邮箱（用来注册 Cloudflare）
- 能登录 GitHub 仓库 `Alex-Xi-Chen/TopBuilder` 的账号

## 第 1 步：注册账号

1. 打开 <https://dash.cloudflare.com/sign-up>
2. 填邮箱、设密码，提交后到邮箱里点验证链接。
3. 如果出现"添加网站 / 域名"之类的引导页，直接跳过。

不需要迁移域名，也不要升级套餐，保持 Free。

## 第 2 步：记下子域名和 Account ID

1. 打开 Workers & Pages 页面：<https://dash.cloudflare.com/?to=/:account/workers-and-pages>
2. 在页面的 **Account Details** 区域找到两样东西：

| 名称 | 样子 | 用途 |
| --- | --- | --- |
| **Your subdomain** | `xxxx.workers.dev` | 记下来，最后发给 Claude |
| **Account ID** | 一串字母数字 | 点旁边的复制按钮，第 4 步要用 |

找不到 Account ID 时的另一个办法：在后台任意页面按 `Ctrl + K`（Mac 是 `Cmd + K`），输入 `Copy account ID`，选中结果即可复制。

## 第 3 步：创建部署用的令牌

1. 打开 Account API tokens 页面：<https://dash.cloudflare.com/?to=/:account/api-tokens>
2. 点 **Create Token**。
3. 在 **Permission policies** 下打开 **Custom** 下拉框，选 **Edit Cloudflare Workers**。
4. 名称随意，例如 `topbuilder-github-deploy`。
5. 账户范围选你自己的账户。
6. 按提示完成创建。

创建后页面会显示一串令牌。**它只显示这一次**，先复制好再离开页面。

## 第 4 步：把两项信息存进 GitHub

1. 打开仓库的 Secrets 页面：<https://github.com/Alex-Xi-Chen/TopBuilder/settings/secrets/actions>
2. 点 **New repository secret**，按下表各建一条：

| Name（必须完全一致） | Secret（粘贴的内容） |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 第 3 步复制的令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | 第 2 步复制的 Account ID |

每条填完点 **Add secret**。名称全大写，中间是下划线。

## 第 5 步：告诉 Claude

在对话里回复"好了"，并把第 2 步的子域名（`xxxx.workers.dev`）发过去。

| 信息 | 能不能发在聊天里 |
| --- | --- |
| 子域名 `xxxx.workers.dev` | 可以，它本来就是公开地址的一部分 |
| 令牌 | **不能**。只存在 GitHub Secrets 里 |
| Account ID | 不需要发，存进 Secrets 即可 |

## 完成后的检查清单

- [ ] Cloudflare 账号已注册并验证邮箱
- [ ] 已记下 `xxxx.workers.dev` 子域名
- [ ] 已创建 **Edit Cloudflare Workers** 令牌并复制
- [ ] GitHub 里有 `CLOUDFLARE_API_TOKEN`
- [ ] GitHub 里有 `CLOUDFLARE_ACCOUNT_ID`
- [ ] 已把子域名发给 Claude

## 之后会发生什么

这部分由 Claude 完成，不需要你操作：

1. 把助手的服务端代码和自动部署加进仓库。
2. GitHub 用你存的令牌把服务部署到你的 Cloudflare 账号。
3. 把网站的助手面板接到这个服务上并测试。
4. 测试通过后，问你是否发布到线上。

## 额度、费用和超额

- 按官方单价估算，每天 10,000 Neurons 大约够 300–400 轮问答。具体取决于最终选用的模型，这是估算值。
- 额度用完后，助手会自动退回脚本式回答（答案仍来自站内指南），不会报错。
- 没有绑卡，就不会产生任何费用。
- 用量可以在这里查看：<https://dash.cloudflare.com/?to=/:account/ai/workers-ai>

## 常见问题

**令牌忘了复制，或者丢了。**
回到第 3 步的页面，删掉旧令牌，重新创建一个，再到 GitHub 把 `CLOUDFLARE_API_TOKEN` 更新成新的。

**Secret 的名称写错了。**
GitHub 的 Secret 不能改名。删掉写错的那条，按正确名称重新建。

**以后想停用。**
在第 3 步的页面删除令牌，自动部署就失效了。想彻底关掉助手服务，在 Workers & Pages 页面删除对应的 Worker。

**这个令牌能做什么？**
它能在你的 Cloudflare 账号里部署和修改 Workers。它存在 GitHub Secrets 里，加密保存，Claude 读不到，只有自动部署运行时会用到。

**部署时提示缺少权限怎么办？**
官方文档没有明确写这个令牌模板是否足够部署带 AI 功能的服务。如果第一次部署提示缺权限，Claude 会告诉你具体要加哪一项。

**页面和教程对不上。**
Cloudflare 后台偶尔改版。以下面的官方文档为准，或者把你看到的页面描述给 Claude。

## 官方文档

- 用 GitHub Actions 部署 Workers（令牌和 Secrets 的官方步骤）：<https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/>
- 查找 Account ID：<https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/>
- workers.dev 子域名：<https://developers.cloudflare.com/workers/configuration/routing/workers-dev/>
- Workers AI 价格与免费额度：<https://developers.cloudflare.com/workers-ai/platform/pricing/>
- Workers AI 数据使用说明：<https://developers.cloudflare.com/workers-ai/platform/data-usage/>
- Workers 免费套餐限制：<https://developers.cloudflare.com/workers/platform/limits/>
