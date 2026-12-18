# 双向评价：站长操作指南

公开网站上的双向评价由你在 Firebase 后台手动管理：批准承包商、登记完工的工程、在需要时删除评价。代码和规则已经做好，下面是你要做的事。全部在 Firebase 控制台里操作，项目 ID 是 `topbuilder-home`，地址：<https://console.firebase.google.com/project/topbuilder-home>。

## 它是怎么运作的

- 承包商和业主先在网站上正常注册账号。你批准承包商，并在工程完工后登记这个工程。
- 登记后，业主和承包商都能在 **Account → Reviews** 里互相评价。评价期是完工日起 14 天。
- 双方的评价都提交后才同时公开；如果只有一方提交，到第 14 天结束时公开。承包商的评价只有那位业主自己能看到。
- 网站不展示任何虚构的承包商或评价。没有你批准的承包商，公开网站上就没有承包商资料页。

## 第 1 步：发布新规则和索引（只做一次，必须先做）

新规则里有 `contractors`、`jobs`、`reviews` 三个集合；评价列表还要一个索引。**没发布之前，评价功能不会工作。**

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

也可以先不建：第一次打开承包商资料页时，浏览器控制台（按 F12）会出现一条 Firebase 给的链接，打开它就能一键建好这个索引。没有索引时资料页会显示"评价加载失败"。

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
| `intro` | string | 简介，英文，空行分段 |
| `active` | boolean | `true` 表示公开；改成 `false` 就下架，资料页显示"未找到" |

保存后，资料页是 `https://topbuilderhome.com/#profile/<UID>`。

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
| `title` | string | 工程名称，例如 `Kitchen remodel in Leslieville` |
| `service` | string | 服务类型，只能用：`home`、`kitchen`、`bathroom`、`basement`、`addition`、`commercial` |
| `completedAt` | **timestamp** | 完工日期和时间。类型一定要选 **timestamp**，不能填成 string |

注意：

- `completedAt` 填成文字的话，这个工程会被网站跳过，评价无法开始。
- 评价从 `completedAt` 起开放，到 14 天后结束。填将来的日期，工程在 Reviews 里显示为"即将开始"。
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

## 试运行（正式使用前做一次）

用你自己的两个账号走完整个流程：

1. 用两个不同的邮箱在网站上各注册一个账号，一个当承包商，一个当业主。
2. 按第 2 步批准"承包商"账号，按第 3 步登记一个 `completedAt` 是现在或稍早的工程（业主和承包商就是这两个账号）。
3. 用业主账号登录，**Account** → **Reviews**，写评价并提交。此时评价还是隐藏的。
4. 用承包商账号登录，在 **Reviews** 里写对业主的评价并提交。两条评价同时公开。
5. 打开承包商的资料页 `#profile/<UID>`，确认业主的评价出现。
6. 试完后清理：删除 `reviews` 里的两个测试文档（`<工程ID>_homeowner` 和 `<工程ID>_contractor`）、`jobs` 里的测试工程和 `contractors` 里的测试承包商。

## 出问题时

| 现象 | 原因和办法 |
| --- | --- |
| Reviews 里什么都没有 | 这个账号的 UID 没出现在任何 `jobs` 的 `homeownerUid` 或 `contractorUid` 里，检查 UID 有没有复制错 |
| 资料页显示"未找到" | `contractors` 里没有这个 UID，或者 `active` 不是 `true` |
| 资料页显示评价加载失败 | 索引还没建好，或者访问者的电脑时钟快了 5 分钟以上 |
| 提交评价被拒绝 | 评价期（完工后 14 天内）已过或未开始；或 `jobs` 里的字段类型不对 |
