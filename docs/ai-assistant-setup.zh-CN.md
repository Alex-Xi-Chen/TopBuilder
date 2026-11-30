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

- 实测每次由模型作答约消耗 6 到 17 Neurons，平均约 13（输入 1,100 到 1,900 tokens，其中约 1,000 tokens 是固定不变的指令，被 Cloudflare 缓存后按半价计；输出 20 到 160 tokens），每天 10,000 Neurons 大约够 750 次，最少也有约 580 次。只有关于助手自身和联系人工的问题（例如"你是机器人吗""能和真人沟通吗"）以及填写需求时的逐步提问是在浏览器里直接回答的，不消耗额度；其余问题（包括"是否收费""如何审核承包商"这类关于 TopBuilder 的问题）都由模型作答。
- 模型偶尔会响应很慢。第一个模型 6 秒内没有开始作答，服务会改问第二个模型（再等 5 秒后改问第三个）；页面最多等 15 秒，超时就退回脚本式回答。
- 额度用完后，助手会自动退回脚本式回答（答案仍来自站内指南），并提示一次"AI 模型暂时不可用"，不会报错。额度在 UTC 0 点重置。
- 没有绑卡，就不会产生任何费用。
- 用量可以在这里查看：<https://dash.cloudflare.com/?to=/:account/ai/workers-ai>

## 常见问题

**令牌忘了复制，或者丢了。**
回到第 3 步的页面，删掉旧令牌，重新创建一个，再到 GitHub 把 `CLOUDFLARE_API_TOKEN` 更新成新的。

**Secret 的名称写错了。**
GitHub 的 Secret 不能改名。删掉写错的那条，按正确名称重新建。

**以后想停用。**
- 只关掉 AI、保留助手面板：把仓库里 `src/assistant-config.js` 的地址改成空字符串 `""` 并发布。助手会只用站内指南在浏览器里回答，不再向外发送任何内容。
- 停止自动部署：在第 3 步的页面删除令牌。
- 彻底关掉服务：在 Workers & Pages 页面删除对应的 Worker（同时按上面第一条清空地址）。

**想换掉 workers.dev 子域名。**
服务地址形如 `https://topbuilder-assistant.<子域名>.workers.dev`，访客的浏览器会请求这个地址，所以子域名是公开可见的。换成网站自己的域名 `assistant.topbuilderhome.com`，或者只换掉子域名，步骤见 [AI 助手：把服务地址换成 assistant.topbuilderhome.com](assistant-domain.zh-CN.md)。

**对话内容会被保存吗？**
服务本身不存储也不记录对话内容。Cloudflare 说明 Workers AI 不保留提示词和回答，也不用于训练。另外请确认一处：打开 Cloudflare 后台的 AI → AI Gateway，如果里面出现了名为 `default` 的网关，进入它的设置把日志（Logs）关掉。服务每次调用已经带了"不要记录"的请求头，这一步是双重保险。

**这个令牌能做什么？**
它能在你的 Cloudflare 账号里部署和修改 Workers。它存在 GitHub Secrets 里，加密保存，Claude 读不到，只有自动部署运行时会用到。

**部署时提示缺少权限怎么办？**
实测"Edit Cloudflare Workers"这个令牌模板已经足够部署带 AI 功能和限流的服务，不需要额外权限。如果以后 Cloudflare 调整了权限，部署日志会写明缺哪一项。

**页面和教程对不上。**
Cloudflare 后台偶尔改版。以下面的官方文档为准，或者把你看到的页面描述给 Claude。

## 官方文档

- 用 GitHub Actions 部署 Workers（令牌和 Secrets 的官方步骤）：<https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/>
- 查找 Account ID：<https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/>
- workers.dev 子域名：<https://developers.cloudflare.com/workers/configuration/routing/workers-dev/>
- Workers AI 价格与免费额度：<https://developers.cloudflare.com/workers-ai/platform/pricing/>
- Workers AI 数据使用说明：<https://developers.cloudflare.com/workers-ai/platform/data-usage/>
- Workers 免费套餐限制：<https://developers.cloudflare.com/workers/platform/limits/>
