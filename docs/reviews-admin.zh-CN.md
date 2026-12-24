# 双向评价：站长操作指南

公开网站和 TopBuilder app（1.2.0 起）上的双向评价由你在 Firebase 后台手动管理：批准承包商、登记完工的工程、在需要时删除评价。代码和规则已经做好，下面是你要做的事。全部在 Firebase 控制台里操作，项目 ID 是 `topbuilder-home`，地址：<https://console.firebase.google.com/project/topbuilder-home>。

## 它是怎么运作的

- 承包商和业主先在网站上正常注册账号。你批准承包商，并在工程完工后登记这个工程。
- 登记后，业主和承包商都能在网站或 app 的 **Account → Reviews** 里互相评价。评价期是完工日起 14 天。
- 双方都提交后，业主对承包商的评价立即出现在公开资料页，星级和评价数量自动更新。承包商对业主的评价仅双方可见。如果只有一方提交，仍等到完工满 14 天后才按上述范围显示。
- 网站和 app 都不展示任何虚构的承包商或评价。没有你批准的承包商，就没有承包商资料页。

## App 里也能写评价（1.2.0 起）

TopBuilder app 从 1.2.0 起有和网站一样的评价：**Account → Reviews** 的分组和文字与网站相同，承包商资料页也一样。对你来说几乎没有区别：

- app 写入的评价文档和网站写入的完全相同（没有 `source` 字段），你在 `reviews` 里分不出是在哪边写的，也不需要分。批准承包商、登记工程、删除评价都照本指南做，网站和 app 同时生效。
- 两边都会拒绝含有电话号码、邮箱地址、网址或辱骂词语的评价。网站的两个评价表单下方写着"By sending your review you agree to the Terms, including the rules for reviews."（提交即同意条款）；app 每次都要求勾选"I agree to the Terms, including the rules for reviews."才能提交。
- app 把评价草稿存在手机上，直到评价真正存进数据库。网络慢时 app 显示"This is taking longer than usual. Keep the app open: we will tell you when your review is through, or if you need to send it again."，和网站的提示不同，这是有意的：app 只发送一次，网络恢复后不会自动重发，所以请用户保持 app 打开，等它报告结果。没发送成功时，app 在这个工程上显示"Your review may not have reached us. Check it and send it again."。有人说评价没提交上，就在 `reviews` 里找 `<工程ID>_homeowner` 或 `<工程ID>_contractor`：不在的话，请他在 app 里打开这个工程再提交一次，草稿还在。
- app 不会自动刷新：打开 Reviews、回到 app 或下拉页面时重新读取。
- app 有网站没有的两样东西：每条评价下的 **Report**（举报或屏蔽，见下面的[举报](#举报)和[屏蔽通知](#屏蔽通知)），以及 **Account → Profile → Delete account**（见[账户删除请求](#账户删除请求)）。它们都以留言的形式存进 `contactMessages`，和联系表单的留言一样转到 contact@topbuilderhome.com。

app 上架后，第 4 步的通知邮件可以在 "open the Reviews tab and write your review." 后面加一句：`You can also do it in the TopBuilder Home app on iPhone or iPad: Account → Reviews.`

## 第 1 步：发布新规则和索引（必须先做；规则有改动时要重新发布）

新规则里有 `contractors`、`jobs`、`reviews` 三个集合；评价列表还要一个索引。**没发布之前，评价功能不会工作。**

**以后只要网站更新改了 `firestore.rules`，都要先发布新规则，再让网站上线。** 这一版网站需要含有 `paired` 的规则（在 `firestore.rules` 里搜 `paired` 就能确认）。规则里没有 `paired` 的话：业主后提交时，业主的评价会被拒绝（提示 This review could not be accepted）；承包商后提交时，业主的评价会一直不公开，要等到完工满 14 天。所以先发布规则，再让网站上线。

方法一（命令行，规则和索引一起发布）：

```bash
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project topbuilder-home
```

方法二（控制台）：

1. 规则：打开 **Firestore Database** → **Rules**，把仓库里 `firestore.rules` 的全部内容粘贴进去，点 **Publish**。
2. 索引：打开 **Firestore Database** → **Indexes** → **Composite** → **Add index**，按下表填写，点 **Create**，等状态变成 **Enabled**（通常几分钟）。

| 项目 | 填写 |
| --- | --- |
| Collection ID | `reviews` |
| 字段 1 | `aboutUid`，Ascending |
| 字段 2 | `side`，Ascending |
| 字段 3 | `visibleFrom`，Ascending |
| Query scope | Collection |

也可以先不建：第一次打开承包商资料页时，浏览器控制台（按 F12）会出现一条 Firebase 给的链接，打开它就能一键建好这个索引。没有索引时，资料页的评价部分只显示一行"评价加载失败"（英文是 The reviews could not be loaded），不显示星级和评价。

## 审核承包商

在 **Firestore Database → Data → contractorApplications** 打开新申请。每份申请都要跟进，每到一个阶段就给申请人发邮件。

1. **已收到**。向申请表里的 `email` 确认已收到申请。申请免费。
2. **核实中**。通知申请人正在审核，列出需要补充的材料。查公司资料，打电话核实公司名称、经营年限、负责人和联系方式，确认服务内容、覆盖地区及完工案例。行业有要求时，还要核对保险证明和执照。
3. **审核结果**。发邮件告知通过或未通过。未通过就停止。通过后按第 2 步准备资料页，先保持不公开。发邮件说明收费方式和金额，等申请人确认同意。收费尚未定好或服务地区还没开放时，先保持下架。
4. **已上线**。按第 2 步公开并检查资料页后，把链接发给申请人。

审核笔记、证明文件和往来确认只在内部保存。不要把这些内容放入 `contractors/<UID>` 或代码仓库。

## 第 2 步：批准一个承包商

1. 让承包商先在网站上注册并登录一次。
2. 打开 **Authentication** → **Users**，找到他的邮箱，复制 **User UID**。
3. 打开 **Firestore Database** → **Data** → **Start collection**（已有时点 `contractors`）→ **Add document**。
4. **Document ID** 填刚才复制的 UID（不要选 Auto-ID）。
5. 添加下面 5 个字段，字段名和类型必须完全一致，然后点 **Save**：

| 字段 | 类型 | 填什么 |
| --- | --- | --- |
| `name` | string | 公司或承包商名称，会显示在资料页 |
| `services` | array | 服务类型，每项是 string，只能用：`home`、`kitchen`、`bathroom`、`basement`、`addition`、`commercial` |
| `area` | string | 服务地区，例如 `Toronto and York Region` |
| `intro` | string | 简介，英文，空行分段；第一段的前 160 个字符左右会作为搜索结果里的介绍 |
| `active` | boolean | 先填 `false`。改成 `true` 就公开，改回 `false` 就下架 |

正式承包商通过审核、同意收费且服务地区已开放后，才把 `active` 改成 `true`。在未登录的浏览器中打开 `https://topbuilderhome.com/#profile/<UID>`（把 `<UID>` 换成实际值），核对公司和服务信息后发出上线邮件。测试账号另按下文的“App Review 测试账号”或“试运行”操作。

注意：

- `contractors` 里的文档是公开的：任何人都能读到 `active` 为 `true` 的承包商文档里的全部字段，不只是资料页上显示的部分。不要在这里放电话、邮箱、地址或内部备注。
- `name` 不能为空。空的或只有空格的话，资料页显示"未找到"，和 `active` 不是 `true` 时一样。
- `services` 必须是 array，每项只能是上表列出的 6 个服务类型之一；拼错或不在表里的会被网站忽略，不显示。
- `active` 不是 `true` 的承包商，登录后在 **Reviews** 里也看不到他作为承包商的工程。

## 第 3 步：登记一个完工的工程

工程完工后，在 `jobs` 里加一条，评价才能开始。

1. 打开 **Firestore Database** → **Data** → `jobs` → **Add document**。
2. **Document ID** 选 **Auto-ID**。
3. 添加下面 7 个字段，然后点 **Save**：

| 字段 | 类型 | 填什么 |
| --- | --- | --- |
| `homeownerUid` | string | 业主的 User UID（Authentication 里复制） |
| `contractorUid` | string | 承包商的 User UID，与 `contractors` 的 Document ID 相同 |
| `contractorName` | string | 承包商名称，与 `contractors` 里的 `name` 一致；它会作为承包商评价的署名 |
| `homeownerDisplay` | string | 业主的名字加姓的首字母，例如 `Alex C.`；它会作为业主评价的署名 |
| `title` | string | 工程名称，例如 `Kitchen remodel in Leslieville`；只有业主和承包商两人能看到，但也不要写街道地址 |
| `service` | string | 服务类型，只能用：`home`、`kitchen`、`bathroom`、`basement`、`addition`、`commercial` |
| `completedAt` | **timestamp** | 完工日期和时间。类型一定要选 **timestamp**，不能填成 string |

注意：

- `jobs` 里的文档，业主和承包商两人都能读到全部字段，其他人读不到。
- `completedAt` 填成文字或数字的话，这个工程会被网站跳过，评价无法开始。
- `service` 拼错或不在表里的话，评价照常进行，但 Reviews 和资料页的评价上不显示服务类型。
- `completedAt` 在控制台里按你电脑的时区输入（输入框旁边会显示 UTC 偏移）。要的是多伦多当地完工日期、多伦多时间中午前后，这样评价期不会差一天：
  - 电脑设成多伦多时间：填完工日期，12:00。
  - 电脑设成中国时间：填完工日期的**后一天**，02:00（冬令时是多伦多 13:00，夏令时是 14:00，两种情况都还是同一个多伦多日期）。
- 评价从 `completedAt` 起开放，到 14 天后结束。填将来的日期，工程在 Reviews 里显示为"即将开始"。
- 晚登记也要填真实的完工日期，评价期仍从完工日算起：晚几天登记，双方能写评价的时间就少几天；完工超过 14 天才登记，评价期已经结束，双方都不能再写。
- 登记后不要再改这些字段：评价会复制一份工程信息，改了会对不上。UID 抄错了的，按[改正抄错的 UID](#改正抄错的-uid)改正。

## 第 4 步：通知双方

登记后给业主和承包商各发一封邮件。可以直接用下面的英文模板（把方括号里的内容换掉）：

> Subject: Your project is finished: review each other on TopBuilder
>
> Hi [first name],
>
> Thanks for working on "[project title]". You can now review [the other party's name] on TopBuilder. Sign in at https://topbuilderhome.com/#account, open the Reviews tab and write your review.
>
> You have until [completedAt + 14 days, for example March 14, 2027] to write it. Reviews stay hidden until both of you have written one, or until that date, whichever comes first.
>
> The TopBuilder team

## 删除一条评价

1. 打开 **Firestore Database** → **Data** → `reviews`。
2. 评价的 Document ID 是 `<工程ID>_homeowner`（业主评价承包商）或 `<工程ID>_contractor`（承包商评价业主）。点开它，核对内容。
3. 点文档右上角的三个点 → **Delete document**。

删除后评价立即从网站消失，app 下次读取时也不再显示。如果评价期（完工后 14 天）还没结束，作者可以重新写一条；已结束则不能再写。

**要隐藏一条已公开的评价，唯一的办法是删除它的文档。** 不要手动改 `visibleFrom`：业主的评价在双方都提交后公开时，网站和 app 还会写入 `paired: true`（只有一方提交、到期自动公开的不写），资料页凭这个字段显示评价，只改 `visibleFrom` 的话评价仍然公开。万一你改过 `visibleFrom`，一定要同时删除这条评价的 `paired` 字段。

两条评价都已公开时，只删其中一条，另一条仍然公开，不会跟着隐藏。

## 改正抄错的 UID

登记工程或承包商时把 UID 抄错了（抄错的 UID 在 **Authentication** 里搜不到，而这个人的账号的 UID 和它只差几个字符），这样改正。要把工程改给另一个账号，不是这里的情况，见[出问题时](#出问题时)最后一行。

1. 工程里的 UID 抄错了：打开这个工程，把 `homeownerUid` 或 `contractorUid` 改成正确的 UID（从 Authentication 里复制）。
2. 承包商文档的 Document ID 抄错了：Document ID 不能改。按[第 2 步](#第-2-步批准一个承包商)用正确的 UID 新建一个文档，5 个字段填得和旧文档一样；他的工程的 `contractorUid` 多半是照着旧文档抄的，也一样抄错了，按第 1 条改正；最后删除旧文档。
3. 评价：在 `reviews` 上用 **Filter** 筛选 `aboutUid` 等于抄错的 UID 的评价。这些是对方写他的评价，写的就是他，**不要删除**：评价期过了就不能再写了，承包商资料页上的评价也会跟着消失。把每条的 `aboutUid` 改成正确的 UID：把鼠标移到这个字段上，点铅笔图标，改好后点 **Update**。其他字段都不要动，作者写的内容不会改变。抄错的 UID 不是任何人的账号，不可能写过评价，所以不会有 `authorUid` 是它的评价。

改好后，他在 Reviews 里就能看到这些工程，评价期内可以写评价；对方写他的评价也会照常显示给他（双方都写了，或者评价期结束后）。业主写承包商的评价会出现在正确 UID 的资料页上（`https://topbuilderhome.com/#profile/<正确的 UID>`）。

## 举报

条款写明：**每条举报都在 24 小时内处理**。谁看 contact@topbuilderhome.com 的收件箱，谁就负责。举报有两种来法：

- **从 app 来**：用户点评价下的 **Report** → **Report this review**，app 打开联系表单，留言已经填好 `Report a review`、`Review: <评价的 Document ID>` 和 `Reason: `，用户写上理由后发送。邮件标题是 `TopBuilder review report - …`。
- **从网站来**：网站没有举报按钮，用户在联系页留言。留言第一行是 `Report a review` 的，标题同上；其余的是普通的 `TopBuilder contact form - …`，要按留言里的承包商名字和评价内容自己找到那条评价。

处理：

1. 在 `reviews` 里打开那条评价（Document ID 是 `<工程ID>_homeowner` 或 `<工程ID>_contractor`），看内容。
2. 对照条款里的评价规则（Terms → Reviews）：不能有威胁、骚扰、仇恨或歧视言论、色情内容、针对个人的侮辱、脏话、个人信息（电话、邮箱、住址等）、链接或网址，不能是虚假、抄袭或收钱写的评价。网站和 app 在提交前会拦下电话号码、邮箱、链接和常见的脏话，但拦不全，这次更新上线（合并到 `main`）之前写的评价也没有经过这个检查，所以每一条都要自己看。写评价的人提交前都同意过这些规则：网站的评价表单下写着"By sending your review you agree to the Terms, including the rules for reviews."，app 要求勾选同意。
3. 违反规则的，按上面的[删除一条评价](#删除一条评价)删除。明显恶意或屡次违规的账号，可以在 **Authentication** → **Users** 里停用（账号右边的三个点 → **Disable account**），条款写明我们可以关闭这类账号。
4. 回复举报人处理结果：已删除，或者没有违反规则所以保留。

## 屏蔽通知

app 里点评价下的 **Report** → **Block this person**，会在这台手机上隐藏那个人写的所有评价，原处只显示"A review is hidden because you blocked its author."。用户在 **Account → Profile** → **Blocked people** 里可以 **Unblock all**。屏蔽只影响那台手机显示什么，数据库里什么都没变。

登录状态下屏蔽时，app 还会发一条留言通知你：邮件标题是 `TopBuilder block notice - …`，留言写着 `Block notice (sent by the app)`、`Account ID: <屏蔽的人>`、`Blocked account: <被屏蔽的人>` 和 `Review: <评价的 Document ID>`。这种邮件不给用户发自动确认，也不需要回复。收到后：

1. 看一下两个账号：在 **Authentication** 里按 UID 搜这两个人，在 `contractors` 里看谁是承包商，在 `jobs` 里看他们之间有哪些工程。
2. 看一下那条评价。违反条款的，按[举报](#举报)处理。
3. 需要时停止为这两个人配对：以后不要再介绍他们合作。
4. 明显恶意的账号，可以在 **Authentication** 里停用。

## 账户删除请求

隐私政策承诺：有人要求删除账号后，**30 天内**删除他写的评价、关于他的评价、他的工程记录、他的承包商资料（他是承包商的话）和他登录时发的请求。没登录时发的请求不和任何账号相连，有人要删时按[修改或删除请求](#修改或删除请求)处理。

**先记住三条：**

- 留言里打的字，包括名字、邮箱、正文和正文里写的 UID，谁都可以随便填，什么都证明不了。邮件标题和 `Sent from:` 也是跟着留言内容走的，同样可以伪造。
- 留言邮件**第一行**的 `Account ID` 只说明留言是从哪个账号发出的（规则保证它就是发留言时登录的那个账号；`none` 表示没有登录），不能说明是谁打的字：网站上的登录会一直保持（"Remember me" 默认勾选），别人可能用了他没有退出登录的电脑。
- 能证明是本人的只有：你**写信到一个邮箱后，从那个邮箱收到的回复**；以及，只对从 app 来的删除请求，**账号确实已经被删除了**（Firebase 只允许刚登录过的人删除自己的账号）。

每封留言邮件的第一行是 `Account ID:`，第二行是 `Sent from:`（`app` 或 `web`），然后才是发信人自己填的 `Name:` 和 `Email:`。用第一行的 `Account ID` 之前，先在控制台核对：打开 **Firestore Database** → **Data** → `contactMessages`，打开这条留言（Document ID 就是邮件标题最后 ` - ` 后面那串字符），确认它的 `uid` 字段和第一行一样。

请求有三种来法：从 app 来、从网站或邮件来，以及用旧版 app 删除的账号（不发请求，要你自己找）。

### 从 app 来的请求

1.2.0 起，用户在 **Account → Profile → Delete account** 删除账号：app 先发出删除请求，再立刻删除他的登录账号和 `users` 里的资料。邮件标题是 `TopBuilder account deletion request - …`，第二行是 `Sent from: app`，留言第一行是 `Account deletion request (sent by the app)`。第一行的 `Account ID` 是发请求的人自己的账号，所以这种请求只能删除他自己的账号。真正的 app 发的删除请求一定带着 UID：第一行是 `Account ID: none`（`contactMessages` 里这条留言没有 `uid`）的，不是 app 发的，按[从网站或邮件来的请求](#从网站或邮件来的请求)处理，不要回信到它的 `Email:`。

1. 核对第一行的 `Account ID`（见上面）。
2. 在 **Authentication** → **Users** 里搜这个 UID：
   - 账号已经不存在：做下面的[要删除的文档](#要删除的文档)，然后用下面第二个模板回信到留言里的 `Email:`。真正的 app 在这里填的是账号的邮箱，但这一行可以伪造（例如有人用一个临时账号发了一条填着别人邮箱的请求，再删掉这个账号），所以这封回信写得让没有要求过删除的人收到也不会误会。
   - 账号还在：删除可能还没完成，过几天再查。**请求发出 7 天后账号还在**，说明删除没有完成：记下账号在 Authentication 里登记的邮箱，写信到这个邮箱，问他是否还要删除账号，**收到这个邮箱的回复之前什么都不要删**。他确认要删，你就删除登录账号（**Authentication** → **Users**，账号右边的三个点 → **Delete account**），再做[要删除的文档](#要删除的文档)，回信也寄到这个邮箱。

app 发出请求前会检查他是不是刚登录过（Firebase 只允许刚登录的账号删除自己），所以账号还在的情况应该很少。

### 从网站或邮件来的请求

网站没有删除按钮，用户在联系页留言或直接发邮件。不管第一行的 `Account ID` 是什么，都要先写信确认：网站上的登录会一直保持（"Remember me" 默认勾选），所以即使留言是从这个账号发出的，也可能是别人用了他没有退出登录的电脑。

1. 找到账号：第一行的 `Account ID` 是一个 UID 的（核对过 `contactMessages` 里的 `uid`），在 **Authentication** → **Users** 里按这个 UID 找；是 `none` 或者是直接发来的邮件，就按他说的邮箱在 Authentication 里找。
2. 记下账号在 Authentication 里登记的邮箱，写信到**这个邮箱**（不是留言里填的邮箱），问他是否确认删除账号，并说明会删除哪些内容（见下面的模板）。
3. **收到这个邮箱的确认之后**，删除登录账号（**Authentication** → **Users**，账号右边的三个点 → **Delete account**），再做[要删除的文档](#要删除的文档)，回信寄到这个邮箱。没收到确认，什么都不要删。

### 找出用旧版 app 删除的账号

1.2.0 之前的 app（1.1.0 及更早）里的 Delete account 只删除登录账号和 `users`、`profiles` 里的资料，不发删除请求，你收不到任何邮件，但他的评价、工程记录和请求都还在。这些账号要你自己找：合并到 `main` 那天找一次（从那天起，网站的隐私政策写明 app 里的 Delete account 会开始删除这些内容，而用户手上的还是旧版 app），之后只要还有人在用旧版 app，每两周找一次，这样每个账号都能在 30 天内处理完。

1. 在 **Firestore Database** → **Data** 里记下下面这些 UID（从文档里复制，不要手打）：
   - `jobs` 里每个工程的 `homeownerUid` 和 `contractorUid`；
   - `reviews` 里每条评价的 `authorUid` 和 `aboutUid`；
   - `contractors` 里每个文档的 Document ID；
   - `inquiries` 里每个请求的 `uid`（没有这个字段的跳过）。
2. 逐个到 **Authentication** → **Users** 里按 UID 搜。搜得到的跳过。
3. 搜不到的，再到 `users` 里打开 Document ID 是这个 UID 的文档。网站和 app 在每个账号第一次登录时都会建这个文档，旧版 app 删除账号时会把它删掉：
   - 文档还在：**先停下**，从原文档重新复制 UID，在 Authentication 里再搜一次，搜到了就跳过。还是搜不到，说明登录账号是在 Authentication 里被删除的（例如你在控制台删除的），只留下了这个文档：看文档里的 `name` 和 `email` 确认是谁，再把它当作已经删除的账号，`users` 里的这个文档也一起删除。
   - 文档也不在：是已经删除的账号，或者是你登记工程或承包商时抄错的 UID。只有真实的账号才会作为评价的 `authorUid` 或请求的 `uid` 出现：这个 UID 这样出现过，就是已经删除的账号。没有这样出现过的（只出现在 `jobs`、`contractors` 的 Document ID 或评价的 `aboutUid` 里：这些是你登记的，或者跟着你登记的工程走），先看是不是抄错了。用你登记时用的这个人的邮箱（承包商的申请或业主的请求里的邮箱），在 Authentication 里搜他的账号：
     - 找到的账号的 UID 和这个 UID 只差几个字符（复制时多了或少了几个），而且账号的创建时间（**Created**）早于你登记的时间：是抄错了，不是已经删除的账号。按[改正抄错的 UID](#改正抄错的-uid)改正，不要做[要删除的文档](#要删除的文档)。
     - 找不到账号，UID 完全不同，或者账号是你登记之后才建的：是已经删除的账号（他删除后又用同一个邮箱注册了新账号，或者别人用了他的邮箱）。做[要删除的文档](#要删除的文档)，**不要把任何东西移到新账号上**。
     - 拿不准时，写信到这个邮箱问，收到回复再处理。
4. 对每个已经删除的账号做下面的[要删除的文档](#要删除的文档)。这种情况没有人可以回复，删干净就行。

### 要删除的文档

在 **Firestore Database** → **Data** 里，在集合上用 **Filter**（筛选）按字段找，条件选 `==`，值填这个人的 UID：

1. `reviews` 里他写的评价：`authorUid` 等于他的 UID。
2. `reviews` 里关于他的评价：`aboutUid` 等于他的 UID。
3. `jobs` 里他参与的工程：`homeownerUid` 等于他的 UID 的，和 `contractorUid` 等于他的 UID 的，分两次筛选。
4. `contractors` 里 Document ID 是他 UID 的那个文档（他是承包商的话）。
5. `inquiries` 里他登录时发的请求：`uid` 等于他的 UID。没登录时发的请求没有 `uid`，不和账号相连，这里不删：回信里会请他告诉我们（见模板），他回复了就按[修改或删除请求](#修改或删除请求)处理。
6. `users` 里 Document ID 是他 UID 的文档，和 `profiles` 里 Document ID 是他 UID 的文档（1.0 版 app 写的，可能没有）。从 app 删除的账号，这两个通常已经被 app 删掉了；由你删除账号时要自己删。

每一项都要删干净，30 天内做完。做完后回信。由你删除登录账号的（从网站或邮件来的请求，以及 7 天后账号还在的 app 请求），寄到你删除前记下的账号邮箱：

> Subject: Your TopBuilder account has been deleted
>
> Hello,
>
> We have deleted your TopBuilder account, and removed the reviews you wrote, the reviews about you, the records of your projects, and the requests you sent while logged in.
>
> Requests sent without logging in are not linked to an account, so they were not part of this. If you sent any and would like them deleted too, reply to this email with the email address you gave in them.
>
> The TopBuilder team

从 app 来、账号已经不存在的请求，寄到留言里的 `Email:`：

> Subject: TopBuilder account deletion completed
>
> Hello,
>
> We received a request from the TopBuilder app to delete an account, and it gave this email address. We have now removed the reviews written from that account, the reviews about it, the records of its projects, and the requests sent while logged in to it.
>
> Requests sent without logging in are not linked to an account, so they were not part of this. If you sent any and would like them deleted too, reply to this email with the email address you gave in them.
>
> If you did not ask for this, you can ignore this email.
>
> The TopBuilder team

（他是承包商的话，第一封在 "the records of your projects," 后面加上 "your contractor profile,"，第二封在 "the records of its projects," 后面加上 "its contractor profile,"。）

## 修改或删除请求

有人要修改、取消或删除他发过的请求（`inquiries` 里的文档）时，先写信确认这些请求是他的。不管请求是不是登录时发的、他的留言是从哪个账号发的，都要确认：请求里填的邮箱和名字谁都可以填，留言的 `Account ID` 也可能是别人在他没退出登录的电脑上发的。

每一条请求，都只凭**这条请求里填的邮箱**的回复修改或删除；登录时发的请求，也可以凭账号在 Authentication 里登记的邮箱的回复。找到的请求填的邮箱不一样时，分别写信到每个邮箱，每封信里只列这个邮箱的请求（日期和服务），问他是否确认（写到 Authentication 邮箱的信，可以列出这个账号登录时发的所有请求）。**收到这个邮箱的回复后，才修改或删除这封信里列的请求**，没有回复就不动。他回复的本来就是你写给这个邮箱的信（例如上面删除账号后的回信），这封回复就算确认这个邮箱的请求。

找请求：登录时发的，在 `inquiries` 里按 `uid` 筛选；没登录时发的，按 `email` 筛选，值填他给的邮箱。筛选区分大小写，而请求里的邮箱保留了填写时的大小写（例如 `Sam.K@Example.com`），所以也用全小写的写法试一次，再按他给的名字（`name`）筛选一次，在结果里看邮箱是否相同（不分大小写）。

## 查看或更正个人信息

收到请求后记下日期，**30 天内答复**。先确认身份，再提供或更正资料。姓名、留言中填写的邮箱和账号 ID 都不能单独证明身份。

1. **核实邮箱**。有账号的，按留言 ID 查看 `contactMessages` 里的 `uid`，或按对方提供的账号邮箱在 **Authentication → Users** 找到账号。只给 Authentication 登记的邮箱发确认信。未登录时提交的记录，另给每条记录里填写的邮箱发确认信。不同邮箱分开发，每封只列该邮箱对应记录的日期和类型。等相应邮箱回复确认后，才处理这封信涉及的资料。
2. **查找记录**。在 Firestore 按下表逐项查找。每个筛选条件都单独运行一次（**Filter → ==**），合并结果并按文档 ID 去重。邮箱区分大小写，可试原写法和全小写。逐条核对归属，不要仅凭同名或邮箱相似就合并记录。

   | 集合 | 查找方式 |
   | --- | --- |
   | `users`、`profiles`、`contractors` | 分别打开文档 ID 为账号 UID 的记录 |
   | `inquiries`、`contactMessages` | 分别按 `uid` 查账号 UID，按 `email` 查已确认的邮箱 |
   | `contractorApplications` | 按 `email` 查已确认的邮箱 |
   | `jobs` | 分别按 `homeownerUid`、`contractorUid` 查账号 UID |
   | `reviews` | 分别按 `authorUid`（本人写的）、`aboutUid`（别人写给本人的）查账号 UID |

3. **提供副本**。只把本人资料整理成纯文本，发到对应的已核实邮箱。去掉他人的私人联系方式和内部备注。别人写给本人的评价，只发 `visibleFrom` 已到的部分。尚未到时间的先不发，到时重新检查评价仍在且已对本人可见，再补发。
4. **更正资料**。用户可在网站 **Account → Profile** 自行修改姓名。承包商资料按第 2 步的字段和类型更正。涉及 `jobs` 或 `reviews`，先和负责人确认再改。匹配请求和账户删除分别按[修改或删除请求](#修改或删除请求)和[账户删除请求](#账户删除请求)处理。处理后向已核实的邮箱说明结果。

## App Review 测试账号

提交 app 给苹果审核前，要准备好测试账号和测试数据，让审核员看得到评价的各个部分（`mobile-app/app-store-metadata.md` 的 Review Notes 描述的就是这些数据）。测试承包商**不公开**（`active` 是 `false`），这样公开网站和 app 上不会出现测试承包商或测试评价。

准备：

1. 用两个你能收信的新邮箱在网站上各注册一个账号：**测试业主**（给审核员登录的审核账号）和**测试承包商**。
2. 按第 2 步在 `contractors` 里为测试承包商建文档：`name` 用一看就是测试的名字，例如 `TopBuilder Test Contractor`；`intro` 写明这是 App Review 的测试账号；**`active` 填 `false`**。
3. 按第 3 步登记至少两个工程：`homeownerUid` 是测试业主，`contractorUid` 是测试承包商，`contractorName` 和上面的 `name` 一致，`homeownerDisplay` 例如 `Test H.`，`title` 写明是测试，例如 `Test kitchen project (App Review)`，`completedAt` 填**两天前**（按第 3 步说的时区填）。
4. 留一个工程给审核员写评价：它在测试业主的 Reviews 里显示在 "Waiting for your review" 下。
5. 把另一个工程做成已公开的一对评价：
   1. 把测试承包商的 `active` 临时改成 `true`。
   2. 用测试承包商账号登录网站，**Account → Reviews**，给这个工程写评价并提交。
   3. 马上把 `active` 改回 `false`。
   4. 用测试业主账号（网站或 app）给同一个工程写评价并提交。两条评价立即公开，显示在测试业主的 "Published reviews" 下。

   只有 `active` 为 `true` 的承包商，才能在 Reviews 里看到自己作为承包商的工程，所以要临时打开。按这个顺序做：测试承包商公开的那几分钟里，资料页上还没有评价；业主的评价公开时，资料页已经关闭了。
6. 在 App Store Connect → **App Review Information** 填测试业主的邮箱和密码。**任何测试账号的邮箱和密码都不要写进仓库或任何文档。**

审核期间：

- 测试承包商不公开，所以审核员点承包商的名字会看到 "This profile is not available."；用测试承包商账号登录，Reviews 里也看不到任何工程。提交说明里已经解释了这两点。
- 审核员可能会举报、屏蔽或删除账号，你会收到对应的邮件（review report、block notice、account deletion request）。举报和屏蔽：这是审核员在测试，照常在 24 小时内看一下，测试评价不要删。删除账号：和别的删除请求一样处理（见[账户删除请求](#账户删除请求)）。提交说明请审核员删除的是他自己新建的账号，删除的只是这个账号自己的东西；审核员删除了测试业主的话，测试业主的评价和工程也照常删除，下次提交前按上面的步骤重新准备，并更新 App Store Connect。
- 评价期是完工后 14 天。审核拖得久，或者被拒后重新提交时，先确认给审核员写的那个工程还在 "Waiting for your review" 下；过期了就再登记一个两天前完工的工程。

审核通过后清理：

1. 删除 `reviews` 里两个测试账号的评价（按 `authorUid` 和 `aboutUid` 筛选）、`jobs` 里的测试工程、`contractors` 里的测试承包商。
2. 在 **Authentication** 里删除两个测试账号，再删除 `users` 里它们的文档。

## 发布顺序：规则、网站、app

以后改到评价（规则，或评价文档的字段）时，一定按这个顺序：

1. 先发布**同时接受旧文档和新文档**的规则（方法见第 1 步）。
2. 再让网站上线（合并到 `main`）。
3. 最后发布 app（提交 App Store 审核）。

原因：已经装在用户手机上的 app 会一直按它那一版的格式写评价（`reviewDocument()` 生成的字段），很多人很久都不更新。规则一旦不再接受这种格式，这些手机上的评价就提交不了。所以规则要一直接受已经发布的各版 app 写的文档。

1.2.0 本身不改规则，也不改索引：app 写的评价和现在网站写的一样。先合并网站（条款、隐私政策和评价表单的新文字），再提交 app。

## 试运行（正式使用前做一次）

用你自己的两个账号走完整个流程：

1. 用两个不同的邮箱在网站上各注册一个账号，一个当承包商，一个当业主。
2. 按第 2 步批准"承包商"账号，按第 3 步登记一个 `completedAt` 是现在或稍早的工程（业主和承包商就是这两个账号）。
3. 用访客窗口打开承包商的资料页 `#profile/<UID>` 并保持打开。用业主账号登录，**Account** → **Reviews**，写评价并提交。此时访客看不到这条评价。
4. 保持业主的 **Reviews** 页面打开，在另一个浏览器用承包商账号提交对业主的评价。确认双方的 **Reviews** 页面自动显示这对评价。切回后台标签页时也会自动检查，无需手动刷新。
5. 查看访客窗口，确认业主的评价、条数和平均分自动更新，承包商写给业主的评价仍然保密。网站会在双方提交后为业主的评价自动写入 `paired: true`，无需手工添加。
6. 试完后清理：删除 `reviews` 里的两个测试文档（`<工程ID>_homeowner` 和 `<工程ID>_contractor`）、`jobs` 里的测试工程和 `contractors` 里的测试承包商。

app 1.2.0 提交前，在 iPhone 和 iPad 上装 TestFlight 版本，用 app 把第 2 到第 5 步再走一遍（重新批准测试承包商，登记一个新的测试工程，试完按第 6 步清理），也试一下评价下的 **Report**（举报和屏蔽）和 **Account → Profile → Delete account**（用一个专门注册来删除的账号）。app 不会自动刷新：在 Reviews 页面下拉，或切回 app，就会重新读取。

## 出问题时

| 现象 | 原因和办法 |
| --- | --- |
| Reviews 里什么都没有 | 这个账号的 UID 没出现在任何 `jobs` 的 `homeownerUid` 或 `contractorUid` 里，检查 UID 有没有复制错，复制错了按[改正抄错的 UID](#改正抄错的-uid)改正；如果是承包商，再检查 `contractors` 里他的 `active` 是不是 `true`，不是的话他看不到自己作为承包商的工程 |
| 评价没出现在资料页 | 确认双方都已提交，访客窗口联网且在前台。只有业主提交时，需等到完工满 14 天：打开着的资料页每 10 分钟检查一次到期情况，开着 2 小时后不再检查，切回这个标签页或刷新页面就会重新检查 |
| 资料页显示"未找到" | `contractors` 里没有这个 UID，或者 `active` 不是 `true` |
| 资料页只显示一行"评价加载失败" | 检查网络连接、Firestore 规则是否已发布，以及评价索引是否已启用；也检查打开资料页的那台电脑或手机的日期和时间是否正确。资料页开着时每 10 分钟自动重试一次 |
| 提交评价被拒绝 | 评价期（完工后 14 天内）已过或未开始；或 `jobs` 里的字段类型不对 |
| 改了工程的 `homeownerUid` 或 `contractorUid` 之后，这个工程不在新填的账号的 Reviews 里，或者那里的"自己的评价"不是他写的 | 原来填的账号已经给这个工程写了评价：新账号读不到它，也不能再写一条。在 `reviews` 里打开这个工程的两条评价（`<工程ID>_homeowner` 和 `<工程ID>_contractor`），`authorUid` 或 `aboutUid` 是原来那个账号的都删除（是原来那个人写的，或者是写他的），新账号就能写评价了；评价期内，另一方也可以重新写。原来填的 UID 只是抄错了、不是任何人的账号的，不要删除，按[改正抄错的 UID](#改正抄错的-uid)改正 |
