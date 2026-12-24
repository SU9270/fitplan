# 拍照记录第 1 步：用自己的照片测准确度

目的：看 AI 认食物准不准、快不快，再决定用哪个型号。AI 不估克数，所以**不用称重**。依据是[设计文档](superpowers/specs/2026-12-23-photo-logging-design.md)第 9 节。

**现状（2026-12-24）**：测了 5 张，`deepseek-flash` 平均认对 75%，没到 80% 的线。负责人手头没有更多照片，决定先把功能做出来，所以这份测试暂停。以后攒到新照片，照下面的步骤接着测就行，已经测过的不会重复收费。

## 1. 准备 20 张照片

相册里的旧照片就行，自己做的和食堂、外食各一半左右。一张照片是一个人的一餐，像平时一样随手拍的最好。只拍食物，不要拍到人脸或证件。iPhone 默认的 HEIC 格式可以直接用。

葱姜蒜、盐、酱油这类调料不用写，AI 也会跳过它们。

## 2. 放好照片，写下内容

在「健身APP开发」文件夹里（和 `fitplan` 并排）新建一个文件夹，叫「拍照测试」，照片放进去，文件名不用改。**不要放进 `fitplan` 里**，那是公开的仓库。

然后把每张照片里有什么发给 Claude 就行，用自己的话写，例如：

> IMG_9087：方便面、小白菜、肥牛
> IMG_9102：食堂，宫保鸡丁、米饭、一点泡菜

Claude 会把它整理成「拍照测试」里的 `answers.csv`。格式是两列 `photo,food`：

- `food` 用食物库里的名字；几种都算对时用 `|` 隔开，如 `白米饭|短粒白米饭`；食物库里没有的，前面加 `?`，如 `?老干妈`；它还有别的叫法时用 `|` 接在后面，如 `?老干妈|辣酱`

## 3. 准备 API 密钥

密钥（API key）相当于一串密码，程序靠它使用 AI，费用算在你的账户上。有哪家的密钥就测哪家，两家都有才能比较。

**DeepSeek**

1. 打开 [DeepSeek 开放平台](https://platform.deepseek.com/api_keys)，登录或注册，新建一个密钥，马上复制。
2. 在平台上充值。先充最低金额就够。

**Claude**（和 claude.ai 的会员是两回事，要单独充值）

1. 打开 [Claude Console](https://platform.claude.com/)，登录或注册，绑卡充值。
2. 打开 [Spend limits](https://platform.claude.com/spending/spend-limits)，在 Monthly spend limit 旁边点 Set limit 或 Adjust limit，设一个每月上限。
3. 打开 [API keys](https://platform.claude.com/keys/api-keys)，点 Create key（如果先问要连接什么，选 Somewhere else）。密钥只显示一次，马上复制。

**填到哪里**

用 VS Code 打开 `apps/api/.dev.vars`，在最后加上你有的那一行（或两行），把等号后面换成密钥，保存：

```
DEEPSEEK_API_KEY=你的 DeepSeek 密钥
ANTHROPIC_API_KEY=你的 Claude 密钥
```

这个文件不会被提交到 Git。**不要把密钥发到聊天里。**

## 4. 运行

在终端 A、`fitplan` 文件夹里运行。先检查 `answers.csv` 有没有写错、照片能不能打开，不花钱：

```bash
pnpm --filter @fitplan/api photo:eval -- --dir ../拍照测试 --check
```

再测两个便宜的型号，20 张照片粗算一共不到 0.1 美元：

```bash
pnpm --filter @fitplan/api photo:eval -- --dir ../拍照测试 --model deepseek-flash --model claude-haiku-5-5
```

（只有一家的密钥时，去掉另一家的 `--model`。）

两个都不达标，再测全部四个型号。多出来的 Sonnet 和 Opus 比较贵，粗算再花 1 到 2 美元：

```bash
pnpm --filter @fitplan/api photo:eval -- --dir ../拍照测试
```

结果保存在「拍照测试/results」里。再运行一次不会重复收费，只有照片、型号或提示词变了才会重新问 AI。超过 30 秒没有回答的算没认出来，和 App 里一样。

DeepSeek 默认用「低」思考档，更快更便宜。如果它认得不够准，可以在它的命令后面加 `--effort high` 再试一次。

## 5. 怎么看结果

看最后一行就够了：

| 最后一行 | 意思 | 接下来 |
|---|---|---|
| `PASS` | 有型号两项都达标，后面写着其中最便宜的 | 用它 |
| `STOP` | 食物认不准，或者太慢 | 换型号，或改提示词和食物清单 |
| `NO VERDICT` | 照片不到 20 张 | 继续放照片 |

表格里每个型号一行：

| 列 | 意思 | 达标线 |
|---|---|---|
| `foods right` | 主要食物认对了多少（油和调料不算在内） | 至少 80% |
| `median time` | 等待时间的中位数 | 不超过 10 秒 |
| `extra foods / photo` | 平均每张多认出几样其实没有的食物 | 只作参考，多了要留意 |
| `USD / 1000 photos` | 1000 张照片多少美元，DeepSeek 按高峰价算，平时是一半 | 选达标里最便宜的 |

食物库里没有的食物，AI 说「没有」、而且名字至少有一个字相同，就算对。每张照片那一行的 `accepted 肥牛 = 炖牛肉块` 就是这种情况，扫一眼看是不是同一样东西。
