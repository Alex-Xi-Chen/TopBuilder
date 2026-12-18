# 双向评价：站长操作指南

公开网站上的双向评价由你在 Firebase 后台手动管理：批准承包商、登记完工的工程、在需要时删除评价。代码和规则已经做好，下面是你要做的事。全部在 Firebase 控制台里操作，项目 ID 是 `topbuilder-home`，地址：<https://console.firebase.google.com/project/topbuilder-home>。

## 它是怎么运作的

- 承包商和业主先在网站上正常注册账号。你批准承包商，并在工程完工后登记这个工程。
- 登记后，业主和承包商都能在 **Account → Reviews** 里互相评价。评价期是完工日起 14 天。
- 双方都提交后，业主对承包商的评价立即出现在公开资料页，星级和评价数量自动更新。承包商对业主的评价仅双方可见。如果只有一方提交，仍等到完工满 14 天后才按上述范围显示。
- 网站不展示任何虚构的承包商或评价。没有你批准的承包商，公开网站上就没有承包商资料页。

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
| `active` | boolean | `true` 表示公开；改成 `false` 就下架，资料页显示"未找到" |

保存后，资料页是 `https://topbuilderhome.com/#profile/<UID>`。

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
- 登记后不要再改这些字段：评价会复制一份工程信息，改了会对不上。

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

删除后评价立即从网站消失。如果评价期（完工后 14 天）还没结束，作者可以重新写一条；已结束则不能再写。

**要隐藏一条已公开的评价，唯一的办法是删除它的文档。** 不要手动改 `visibleFrom`：业主的评价在双方都提交后公开时，网站还会写入 `paired: true`（只有一方提交、到期自动公开的不写），资料页凭这个字段显示评价，只改 `visibleFrom` 的话评价仍然公开。万一你改过 `visibleFrom`，一定要同时删除这条评价的 `paired` 字段。

两条评价都已公开时，只删其中一条，另一条仍然公开，不会跟着隐藏。

## 有人要求删除账号

除了平时删除账号要做的事，还要在 **Firestore Database** → **Data** 里删除下面这些文档。在集合上用 **Filter**（筛选）按字段找，条件选 `==`，值填这个人的 User UID：

1. `reviews` 里他写的评价：`authorUid` 等于他的 UID。
2. `reviews` 里关于他的评价：`aboutUid` 等于他的 UID。
3. `jobs` 里他参与的工程：`homeownerUid` 等于他的 UID 的，和 `contractorUid` 等于他的 UID 的，分两次筛选。
4. 如果他是承包商：`contractors` 里 Document ID 是他 UID 的那个文档。

隐私政策写明了删除账号时会删这些评价和工程记录，所以每一项都要删干净。

## 试运行（正式使用前做一次）

用你自己的两个账号走完整个流程：

1. 用两个不同的邮箱在网站上各注册一个账号，一个当承包商，一个当业主。
2. 按第 2 步批准"承包商"账号，按第 3 步登记一个 `completedAt` 是现在或稍早的工程（业主和承包商就是这两个账号）。
3. 用访客窗口打开承包商的资料页 `#profile/<UID>` 并保持打开。用业主账号登录，**Account** → **Reviews**，写评价并提交。此时访客看不到这条评价。
4. 保持业主的 **Reviews** 页面打开，在另一个浏览器用承包商账号提交对业主的评价。确认双方的 **Reviews** 页面自动显示这对评价。切回后台标签页时也会自动检查，无需手动刷新。
5. 查看访客窗口，确认业主的评价、条数和平均分自动更新，承包商写给业主的评价仍然保密。网站会在双方提交后为业主的评价自动写入 `paired: true`，无需手工添加。
6. 试完后清理：删除 `reviews` 里的两个测试文档（`<工程ID>_homeowner` 和 `<工程ID>_contractor`）、`jobs` 里的测试工程和 `contractors` 里的测试承包商。

## 出问题时

| 现象 | 原因和办法 |
| --- | --- |
| Reviews 里什么都没有 | 这个账号的 UID 没出现在任何 `jobs` 的 `homeownerUid` 或 `contractorUid` 里，检查 UID 有没有复制错；如果是承包商，再检查 `contractors` 里他的 `active` 是不是 `true`，不是的话他看不到自己作为承包商的工程 |
| 评价没出现在资料页 | 确认双方都已提交，访客窗口联网且在前台。只有业主提交时，需等到完工满 14 天：打开着的资料页每 10 分钟检查一次到期情况，开着 2 小时后不再检查，切回这个标签页或刷新页面就会重新检查 |
| 资料页显示"未找到" | `contractors` 里没有这个 UID，或者 `active` 不是 `true` |
| 资料页只显示一行"评价加载失败" | 检查网络连接、Firestore 规则是否已发布，以及评价索引是否已启用；也检查打开资料页的那台电脑或手机的日期和时间是否正确。资料页开着时每 10 分钟自动重试一次 |
| 提交评价被拒绝 | 评价期（完工后 14 天内）已过或未开始；或 `jobs` 里的字段类型不对 |
