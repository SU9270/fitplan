# 食物库配图

食物库每个食物一张图，放在 `apps/mobile/assets/library/<文件名>.png`。前 51 张是 2026-11-15、中间 22 张是 2026-11-22、接着 27 张是 2026-12-24、牛肉是 2026-12-25 用 GPT 生图（Codex CLI 里的 Image 2）生成的「釉面陶瓷小摆件」风格。生成过程的原图、每张的提示词和后处理脚本在仓库上一级的 `food-images-gpt/` 文件夹里，不进仓库。

## 图片要求

- 正方形 PNG，白色背景，只有这一样食物
- 食物较长的一边占画面的 76%（四周各留约 12% 空白），这样放在网格里大小一致
- App 里最大显示 96 × 96，所以放进项目的是 **384 × 384**、256 色压缩后的版本（每张约 35 KB）。压缩前先把接近白色（240 以上）的背景提亮成纯白 255，否则在白色卡片上会看到一圈淡灰的方框
- 不要文字和标签：罐头、瓶子一律是没有标签的素面容器
- 颗粒小的食物（豆子、坚果、种子、谷物）画成一小堆或一小碗，缩小后也认得出

## 提示词

把 `{FOOD}` 换成下表最后一列的英文描述：

```
A single {FOOD} as a small realistic miniature figurine, a visibly ceramic, toy-like porcelain figurine
made of glossy glazed porcelain, smooth soft ceramic surfaces with gentle glossy highlights, slightly
simplified shapes with realistic proportions and natural soft colors, soft diffused studio lighting,
viewed from about 45 degrees above, centered with generous empty margin, pure white background, the
object rests on the surface with a soft contact shadow directly beneath it, no text, no labels, no extra
props, square 1:1 product icon, consistent icon set style, no herbs or seasoning flakes, uniform smooth
glaze, like a ceramic toy food.
```

除米饭外，每张都把第一版的西兰花图作为参考图一起传给生图工具（「参考这张图的材质、光线、视角和背景，但画提示词里的食物」），整套风格才统一。文字里写的视角和阴影位置，生图工具基本不理会，靠参考图控制更有效。

## 换图步骤

1. 生成原图（`gen.sh <文件名> raw/broccoli-v1.png`；脚本里固定用 `gpt-6.1-sol`，因为 Codex 用 ChatGPT 账号登录时，默认的新型号会报「不支持」，要换型号就设 `CODEX_MODEL`），用 `postprocess.py` 裁成正方形（食物占 76%），再用 `to-app.py` 缩到 384 × 384、把背景提亮成纯白、压成 256 色（三个脚本都在 `food-images-gpt/`）
2. 用下表的文件名覆盖 `apps/mobile/assets/library/` 里同名的文件
3. 重启 `pnpm dev`（Expo 需要重新打包图片）

新增一个食物：在 `apps/api/data/usda-zh.csv` 那一行的 `library` 列填上文件名（不带 .png）；USDA 里没有的食物写进 `apps/api/data/cn-foods.csv`（见下面「USDA 没有的食物」）。然后把图片放进上面的文件夹，在 `apps/mobile/src/library/images.ts` 加一行，再运行一次 `food:import`。测试会检查三处是否一致。

## 清单（101 张）

| # | 文件名 | 食物 | 英文描述（填进提示词） |
|---|---|---|---|
| 1 | `rice.png` | 白米饭 | bowl of steamed white rice (in a small plain white ceramic bowl) |
| 2 | `brown_rice.png` | 糙米饭 | bowl of cooked brown rice (in a small plain white ceramic bowl) |
| 3 | `oats.png` | 燕麦片（干） | small heap of dry rolled oat flakes |
| 4 | `spaghetti.png` | 意面（煮熟） | neat twirled nest of cooked spaghetti |
| 5 | `buckwheat_noodles.png` | 荞麦面（煮熟） | neat bundle of cooked grey-brown buckwheat soba noodles |
| 6 | `whole_wheat_bread.png` | 全麦面包 | pair of whole wheat bread slices, one leaning on the other |
| 7 | `chicken_breast.png` | 鸡胸肉（烤） | roasted chicken breast fillet |
| 8 | `chicken_thigh.png` | 鸡腿肉（烤，去皮） | roasted chicken drumstick |
| 9 | `beef.png` | 牛肉（瘦肉，熟） | small heap of thin stir-fried lean beef slices, evenly browned |
| 10 | `pork_loin.png` | 猪里脊（烤） | thick slice of roast pork loin |
| 11 | `salmon.png` | 三文鱼（养殖，熟） | salmon fillet, orange-pink with white fat lines |
| 12 | `shrimp.png` | 虾（煮熟） | cooked pink shrimp, curled |
| 13 | `cod.png` | 鳕鱼（熟） | skinless snow-white cod fillet with visible flaky layered texture, no grey skin |
| 14 | `mackerel.png` | 鲭鱼（熟） | whole mackerel fish with blue-green striped back and silver belly |
| 15 | `egg.png` | 水煮蛋 | peeled hard-boiled egg cut in half showing the yellow yolk |
| 16 | `tofu.png` | 北豆腐（老豆腐） | block of firm white tofu |
| 17 | `soy_milk.png` | 无糖豆浆 | plain clear glass of creamy off-white soy milk with a few dried yellow soybeans beside the glass |
| 18 | `edamame.png` | 毛豆（冷冻） | small cluster of three green edamame pods |
| 19 | `black_beans.png` | 黑豆（煮熟） | small heap of small glossy black beans |
| 20 | `greek_yogurt.png` | 希腊酸奶（原味，脱脂） | small bowl of thick white Greek yogurt (in a small plain white ceramic bowl) |
| 21 | `whey_protein.png` | 乳清蛋白粉 | large open plain unlabeled protein powder tub with its lid off and set beside it, showing the powder inside, with a scoop full of powder resting in front |
| 22 | `broccoli.png` | 西兰花（生） | broccoli floret |
| 23 | `spinach.png` | 菠菜（生） | small bunch of dark green spinach leaves |
| 24 | `bok_choy.png` | 小白菜（生） | head of bok choy with white stems and green leaves |
| 25 | `cabbage.png` | 卷心菜（生） | round green cabbage |
| 26 | `carrot.png` | 胡萝卜（生） | orange carrot with a green leafy top |
| 27 | `tomato.png` | 番茄（生） | red tomato with a green stem |
| 28 | `cucumber.png` | 黄瓜（生） | green cucumber |
| 29 | `potato.png` | 土豆（烤，带皮） | baked potato with brown skin, split open on top |
| 30 | `sweet_potato.png` | 红薯（烤） | roasted sweet potato split open showing orange flesh |
| 31 | `corn.png` | 甜玉米（煮熟） | ear of yellow sweet corn |
| 32 | `shiitake.png` | 香菇（生） | pair of brown shiitake mushrooms |
| 33 | `onion.png` | 洋葱（生） | yellow onion |
| 34 | `bell_pepper.png` | 青椒（生） | green bell pepper |
| 35 | `lettuce.png` | 罗马生菜（生） | head of romaine lettuce |
| 36 | `eggplant.png` | 茄子（生） | purple eggplant |
| 37 | `apple.png` | 苹果（带皮） | red apple |
| 38 | `banana.png` | 香蕉 | yellow banana |
| 39 | `orange.png` | 橙子 | orange fruit |
| 40 | `grapes.png` | 葡萄（无籽） | bunch of green grapes |
| 41 | `strawberry.png` | 草莓 | red strawberry |
| 42 | `blueberries.png` | 蓝莓 | small heap of blueberries |
| 43 | `avocado.png` | 牛油果 | avocado cut in half with the pit in one half |
| 44 | `watermelon.png` | 西瓜 | triangular slice of watermelon |
| 45 | `kiwi.png` | 猕猴桃 | kiwi fruit cut in half showing green flesh |
| 46 | `mango.png` | 芒果 | ripe mango |
| 47 | `peanut_butter.png` | 花生酱（含盐） | open plain unlabeled glass jar of peanut butter |
| 48 | `almonds.png` | 杏仁 | small heap of whole almonds with ribbed brown skin |
| 49 | `walnuts.png` | 核桃 | pair of walnuts in their shells, one cracked open showing the wrinkled kernel |
| 50 | `cashews.png` | 腰果（生） | small heap of curved cream-colored cashews |
| 51 | `flaxseed.png` | 亚麻籽 | small heap of tiny flat glossy reddish-brown flaxseeds (in a small plain white ceramic bowl) |
| 52 | `olive_oil.png` | 橄榄油 | small plain unlabeled glass bottle of golden olive oil |
| 53 | `bagel.png` | 贝果 | plain bagel, golden brown, with a hole in the middle |
| 54 | `corn_tortilla.png` | 玉米薄饼 | small stack of soft pale yellow corn tortillas |
| 55 | `pumpkin.png` | 南瓜（煮熟） | two steamed wedges of orange pumpkin with dark green rind |
| 56 | `taro.png` | 芋头（煮熟） | whole taro root with brown ringed skin, beside a cut half showing white flesh with tiny purple specks |
| 57 | `lotus_root.png` | 莲藕（煮熟） | section of lotus root with one cut round slice showing its pattern of holes |
| 58 | `scallops.png` | 扇贝（蒸） | three seared scallops with golden-brown tops |
| 59 | `soft_tofu.png` | 嫩豆腐 | block of soft silken white tofu with a very smooth glossy surface, on a small plain white ceramic dish |
| 60 | `dried_tofu.png` | 豆干 | small stack of three square slices of firm brown pressed dried tofu (Chinese dougan) |
| 61 | `asparagus.png` | 芦笋（生） | small bundle of green asparagus spears |
| 62 | `cauliflower.png` | 菜花（生） | head of white cauliflower with green leaves at the base |
| 63 | `zucchini.png` | 西葫芦（生） | green zucchini |
| 64 | `chinese_broccoli.png` | 芥蓝（生） | small bunch of Chinese broccoli (gai lan) with thick green stems and dark green leaves |
| 65 | `napa_cabbage.png` | 大白菜（生） | head of napa cabbage with pale green crinkly leaves and white stems |
| 66 | `green_beans.png` | 四季豆（生） | small bunch of green beans |
| 67 | `white_mushroom.png` | 白蘑菇（生） | pair of white button mushrooms |
| 68 | `kale.png` | 羽衣甘蓝（生） | small bunch of curly dark green kale leaves |
| 69 | `pear.png` | 梨 | green-yellow pear with a stem |
| 70 | `peach.png` | 桃子 | ripe peach with a pink-orange blush and a small green leaf |
| 71 | `pineapple.png` | 菠萝 | pineapple with its green leafy crown |
| 72 | `cherries.png` | 樱桃 | small cluster of three dark red cherries with stems |
| 73 | `cantaloupe.png` | 哈密瓜 | cantaloupe melon cut in half showing orange flesh and netted rind |
| 74 | `mantou.png` | 馒头 | pair of plain round white Chinese steamed buns (mantou), smooth soft domed tops（另加 no plate, no steamer basket） |
| 75 | `millet.png` | 小米饭 | bowl of cooked yellow millet (in a small plain white ceramic bowl) |
| 76 | `adzuki_beans.png` | 红豆（煮熟） | small heap of small glossy dark red adzuki beans |
| 77 | `mung_beans.png` | 绿豆（煮熟） | small heap of small glossy green mung beans |
| 78 | `rye_bread.png` | 黑麦面包 | pair of dark brown rye bread slices, one leaning on the other |
| 79 | `popcorn.png` | 爆米花（不加油，无盐） | small heap of plain white popcorn |
| 80 | `chinese_yam.png` | 山药（生） | pair of short cut sections of Chinese yam (shan yao) with thin tan-brown skin and bright white cut ends |
| 81 | `sea_bass.png` | 鲈鱼（熟） | whole sea bass fish with silver-grey scales |
| 82 | `beef_shank.png` | 牛腱子（瘦肉，炖） | small overlapping row of three thick slices of braised beef shank with visible tendon marbling |
| 83 | `turkey_breast.png` | 火鸡胸肉（烤） | small overlapping row of three slices of roasted turkey breast, pale meat with a golden-brown edge |
| 84 | `quail_eggs.png` | 鹌鹑蛋（去壳） | small group of three speckled quail eggs |
| 85 | `winter_melon.png` | 冬瓜（煮熟） | thick round cross-section slice of winter melon (wax gourd) with dark green rind, white flesh and pale seeds in the center |
| 86 | `bitter_melon.png` | 苦瓜（煮熟） | whole bumpy green bitter melon |
| 87 | `daikon.png` | 白萝卜（生） | whole white daikon radish with short green leaf stems |
| 88 | `enoki.png` | 金针菇（生） | bundle of long thin white enoki mushrooms with tiny round caps |
| 89 | `king_oyster_mushroom.png` | 杏鲍菇（生） | king oyster mushroom with a thick white stem and a small brown cap |
| 90 | `red_cabbage.png` | 紫甘蓝（生） | red cabbage half, cut side showing purple and white layers |
| 91 | `brussels_sprouts.png` | 抱子甘蓝（煮熟） | small cluster of three green Brussels sprouts, one cut in half |
| 92 | `celery.png` | 西芹（生） | bunch of green celery stalks with leaves |
| 93 | `bean_sprouts.png` | 绿豆芽 | small heap of white mung bean sprouts with pale yellow heads |
| 94 | `water_spinach.png` | 空心菜（生） | bundle of water spinach with long hollow green stems and narrow pointed leaves |
| 95 | `grapefruit.png` | 西柚 | grapefruit cut in half showing pink-red flesh |
| 96 | `dragon_fruit.png` | 火龙果 | dragon fruit cut in half showing white flesh with tiny black seeds and pink skin |
| 97 | `mandarin.png` | 橘子 | whole mandarin orange with three peeled segments beside it |
| 98 | `raspberries.png` | 树莓 | small cluster of red raspberries |
| 99 | `papaya.png` | 木瓜 | papaya cut in half lengthwise showing orange flesh and black seeds |
| 100 | `pistachios.png` | 开心果（无盐） | small heap of pistachios in split shells showing green kernels |
| 101 | `pumpkin_seeds.png` | 南瓜子仁（无盐） | small heap of flat green shelled pumpkin seeds |

## 过敏卡片的大图（9 张）

过敏页每张卡片一张大图，放在 `apps/mobile/assets/allergens/<过敏原>.png`，在 `apps/mobile/src/assistant/allergen-images.ts` 里登记。和上面的 101 张分开放，因为尺寸和底色不同，芝麻也不是食物库里的食物。

- **720 × 720**，255 色加一个底色，每张约 100 KB，共 1 MB。食物同样占 76%
- 底色是卡片的纸色 `#F4F1EA`（`tokens.color.paper`），不是白色，所以卡片上看不到方框。改了这个颜色要重新生成
- 用原图和 `food-images-gpt/to-card.py` 生成：`python3 to-card.py <输出文件夹> peanut_butter=peanut walnuts=tree_nut greek_yogurt=milk egg=egg salmon=fish shrimp=shellfish edamame=soy whole_wheat_bread=wheat sesame=sesame`
- 芝麻是 2026-12-24 新生成的，参考图用奇亚籽。提示词把开头换成 `A single small neat pile of toasted golden sesame seeds, individual teardrop-shaped seeds clearly visible,`，其余和上面一样

## USDA 没有的食物

USDA SR Legacy 里没有的中国常见食物（馒头、千张、山药、杏鲍菇、水发木耳、空心菜、油麦菜、娃娃菜、火龙果），营养数据用《中国食物成分表》，写在 `apps/api/data/cn-foods.csv`：每 100 克的热量和营养素（空着表示未知，存 NULL，不写 0）、一个份量（如 `1 medium`, 100 克）、`reference` 列写明数字出自哪个条目。`food:import` 会把它们和 USDA 食物一起导入，来源记为 `cn_fct`，食物页显示「数据来源：中国食物成分表」。`category` 填一个 USDA 分类名（馒头填 `Baked Products`），这样盘子分格和「早餐、加餐只推荐轻食」的规则把它当作同类 USDA 食物处理。这些食物排在食物库每组的最后。

馒头：223 千卡、蛋白质 7 克、碳水 47 克、脂肪 1.1 克（每 100 克，《中国食物成分表》馒头均值，经香港食物安全中心的营养资料核对）；膳食纤维、糖、钠没有核实，暂时为空。一个中等馒头按 100 克算。

另外 8 种是 2026-12-24 加的，数字查自中国疾控中心营养与健康所的[食物营养成分查询平台](https://nlc.chinanutri.cn/fq/)，每种食物的页面地址写在 `reference` 列：

- 平台的能量单位是千焦，除以 4.184 换算成千卡
- 平台没有份量，「1 份」是我们自己估的：千张 50 克，其余 100 克
- **平台写明数据未经许可不能用于商业目的。** App 要收费或商业上线之前，得先取得许可，或者换数据来源

## 有数据但没放进图片网格的食物

- **木耳**：USDA 只有干木耳（每 100 克 284 千卡），按泡发后的重量记会多算约 10 倍，所以用中国数据的「水发」（27 千卡）。能搜到，没配图
- **茅屋奶酪**：能搜到。2026-12-24 配过图，负责人看过后让从食物库去掉
- **千张**：能搜到。2026-12-24 配过图，负责人看过后让从食物库去掉。名字容易混：很多地方叫它豆皮、豆腐皮，而中国的食物成分表里「豆腐皮」是另一种食物（豆浆表面揭起来晒干的皮，每 100 克 1720 千焦，约 411 千卡，千张是 261 千卡）。App 里搜「豆皮」「豆腐皮」得到的是千张，晒干的那种没有收录
- **藜麦、鹰嘴豆、奇亚籽**：能搜到。原来在食物库里，2026-12-24 负责人让去掉
- **西冷牛排**：能搜到。2026-12-25 负责人让换成平常吃的牛肉。「牛肉（瘦肉，熟）」用 USDA 各部位瘦牛肉的平均值（NDB 13364），不代表某一个部位
- **米饼**：能搜到。它的 USDA 分类是零食（`Snacks`），不符合任何一组的条件，配了图也不会显示
- **油麦菜、娃娃菜**等：和已有的生菜、大白菜长得太像，只能搜索
