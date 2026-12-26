# 食物库配图

食物库每个食物一张图，放在 `apps/mobile/assets/library/<文件名>.png`。现有 68 张是 2026-11-15 到 2026-12-25 分批用 GPT 生图（Codex CLI 里的 Image 2）生成的「釉面陶瓷小摆件」风格。生成过程的原图、每张的提示词和后处理脚本在仓库上一级的 `food-images-gpt/` 文件夹里，不进仓库；从食物库去掉的食物，原图也还在那里。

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

## 哪些食物进食物库

2026-12-25 负责人定的：食物库只放健身人士最常吃的健康食物，不常吃的去掉。去掉的仍能搜索和记录，只是不出现在图片网格里。

判断方法：数 37 篇健身餐、减脂餐、增肌购物清单（21 篇英文、16 篇中文）里，每种食物被几篇提到。

- **至少 4 篇提到才放**；只有英文资料提到的，要到 10 篇（用户是中国留学生，黑豆、羽衣甘蓝这类英文资料常提、中文资料不提的就不放）
- 接近 4 篇的要回去看原句：「不可吃」清单、煲汤的药材、商品广告都不算。山药、茄子就是这样去掉的
- 次数是用关键词数的，只能看个大概，不要当成精确的统计。这些文章也只是推荐和食谱，不是「实际吃了多少」的调查

| 被提到 | 食物 |
|---|---|
| 20 篇以上 | 水煮蛋、燕麦片、牛肉、鸡胸肉、三文鱼、北豆腐、嫩豆腐、红薯、牛油果 |
| 10–19 篇 | 糙米饭、希腊酸奶、西兰花、菠菜、香蕉、杏仁、橄榄油、白米饭、全麦面包、虾、乳清蛋白粉、胡萝卜、番茄、意面、黄瓜、甜玉米、火鸡胸肉、青椒、花生酱、猪里脊、土豆、罗马生菜、白蘑菇、香菇、苹果、梨、蓝莓、牛肉末 90%瘦、西芹 |
| 4–9 篇 | 无糖豆浆、毛豆、核桃、荞麦面、洋葱、芦笋、鸡腿肉、鲭鱼、蛋清、菜花、青豆、南瓜、橙子、罗非鱼、芒果、腰果、鳕鱼、小白菜、草莓、牛腱子、大白菜、金针菇、四季豆、木耳、原味酸奶 |

**每组的数量要是 3 的倍数**（2026-12-25 负责人定的：每行 3 个，最后一行要填满）。现在碳水 12、蛋白质 21、脂肪 6、蔬菜 21、水果 9、高纤维 6、Omega-3 6。

- 为了填满，加了 4 种差一点够标准的：全麦薄饼（8 篇，中文只有 1 篇）、菠萝（5 篇，都是英文）、冬瓜和绿豆芽（各 3 篇，都是中文）
- 一种食物可能同时在几组里（全麦薄饼在碳水和高纤维，牛油果在脂肪、水果和高纤维），加减之前先算清楚每组会变成几个。分组规则在 `packages/core/src/library.ts`
- 馒头只有 1 篇提到，2026-12-26 负责人指定放进碳水组，换掉全麦意面（4–9 篇）：平常更常吃
- 「我的」一组是用户自己收藏的，数量管不了

次数够但没放的：

- 负责人之前决定不放的：牛奶（21 篇）、藜麦（20）、金枪鱼（16）、茅屋奶酪（15）、鹰嘴豆（12）、奇亚籽（5）
- 小扁豆（13）、亚麻籽（5）：和鹰嘴豆、奇亚籽是同一类。奶酪（14）、葵花籽（8）：热量高，多是少量配着吃。柠檬（11）是调味用的
- 紫菜（4）：USDA 只有新鲜紫菜的数据，平时吃的是干的，按它记会差很多

资料（2026-12-25 下载正文后统计）：

- 营养与训练网站（英文）：[Healthline 健身饮食计划](https://www.healthline.com/nutrition/bodybuilding-meal-plan)、[Healthline 增肌食物](https://www.healthline.com/nutrition/26-muscle-building-foods)、[Tua Saúde](https://www.tuasaude.com/en/muscle-building-foods)、[Berry Street](https://www.berrystreet.co/blog/bodybuilding-meal-plan)、[Listonic](https://listonic.com/meal-plans/en/30-day-meal-plan-for-bodybuilders)、[Fitness Volt 购物清单](https://fitnessvolt.com/bodybuilder-clean-bulking-grocery-list/)、[Fitness Volt Terrence Ruffin 一天的饮食](https://fitnessvolt.com/?p=307021)、[Fit Father](https://www.fitfatherproject.com/bodybuilding-grocery-list/)、[Myprotein](https://us.myprotein.com/thezone/nutrition/healthy-shopping-list/)、[Datasport](https://datasport.com/en/essentials/the-athletes-grocery-list-stocking-your-pantry-for-success)、[Peloton](https://www.onepeloton.com/en-GB/blog/muscle-building-foods)、[Life Time](https://experiencelife.lifetime.life/?p=17714)
- 大学和媒体（英文）：[康奈尔大学](https://health.cornell.edu/sites/health/files/docs/External%20Weblinks/Nutrition_QuickMealIdeas.pdf)、[犹他州立大学](https://usu.edu/aggiewellness/files/Athletes-Grocery-Guide.pdf)、[东密歇根大学](https://static.emueagles.com/custompages/sportsmed/forms/TheAthletesGroceryList.pdf)、[WTOP](https://wtop.com/news/2024/02/athletes-guide-to-the-grocery-store-a-shopping-list)、[AOL](https://www.aol.com/17-foods-add-diet-see-185958084.html)、[Yahoo Health](https://health.yahoo.com/wellness/nutrition/healthy-eating/articles/lose-weight-maintain-lean-muscle-060000735.html)、[Fox News](https://foxnews.com/health/10-best-foods-for-muscle-growth.amp)、[Lemon8](https://www.lemon8-app.com/@madisonleeobrien/7371839732018397702?region=us)
- 研究（英文）：[健美运动员访谈](https://pmc.ncbi.nlm.nih.gov/articles/PMC5969027)
- 中文：[人卫健康 春季减肥食谱](https://m.thepaper.cn/newsDetail_forward_32981703)、[澎湃 备餐](https://m.thepaper.cn/baijiahao_15546565)、[新浪体育](https://sports.sina.cn/others/fitness/2018-03-20/detail-ifyskeuc6330098.d.html)、[少数派](https://sspai.com/post/59700)、[什么值得买 1](https://post.smzdm.com/p/a8274l97/)、[2](https://post.smzdm.com/p/a7nq0o6g/)、[3](https://post.smzdm.com/p/ad7dp2dx/)、[4](https://post.smzdm.com/p/a3r5odnn/)、[Calorie Manager](https://calorie-manager.pages.dev/blog/diet-plan)、[美丽佳人 1](https://www.marieclaire.com.tw/beauty/health-fitness/72815)、[2](https://www.marieclaire.com.tw/beauty/health-fitness/71421)、[Beauty321 1](https://www.beauty321.com/post/66181)、[2](https://www.beauty321.com/post/56652)、[PRO360](https://www.pro360.com.tw/guide/fitness_meal)、[早安健康](https://www.edh.tw/article/31062)、[Pinkoi](https://blog.pinkoi.com/tw/hot-topics/2108-healthy-meal)

## 清单（68 张）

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
| 19 | `greek_yogurt.png` | 希腊酸奶（原味，脱脂） | small bowl of thick white Greek yogurt (in a small plain white ceramic bowl) |
| 20 | `whey_protein.png` | 乳清蛋白粉 | large open plain unlabeled protein powder tub with its lid off and set beside it, showing the powder inside, with a scoop full of powder resting in front |
| 21 | `broccoli.png` | 西兰花（生） | broccoli floret |
| 22 | `spinach.png` | 菠菜（生） | small bunch of dark green spinach leaves |
| 23 | `bok_choy.png` | 小白菜（生） | head of bok choy with white stems and green leaves |
| 24 | `carrot.png` | 胡萝卜（生） | orange carrot with a green leafy top |
| 25 | `tomato.png` | 番茄（生） | red tomato with a green stem |
| 26 | `cucumber.png` | 黄瓜（生） | green cucumber |
| 27 | `potato.png` | 土豆（烤，带皮） | baked potato with brown skin, split open on top |
| 28 | `sweet_potato.png` | 红薯（烤） | roasted sweet potato split open showing orange flesh |
| 29 | `corn.png` | 甜玉米（煮熟） | ear of yellow sweet corn |
| 30 | `shiitake.png` | 香菇（生） | pair of brown shiitake mushrooms |
| 31 | `onion.png` | 洋葱（生） | yellow onion |
| 32 | `bell_pepper.png` | 青椒（生） | green bell pepper |
| 33 | `lettuce.png` | 罗马生菜（生） | head of romaine lettuce |
| 34 | `apple.png` | 苹果（带皮） | red apple |
| 35 | `banana.png` | 香蕉 | yellow banana |
| 36 | `orange.png` | 橙子 | orange fruit |
| 37 | `strawberry.png` | 草莓 | red strawberry |
| 38 | `blueberries.png` | 蓝莓 | small heap of blueberries |
| 39 | `avocado.png` | 牛油果 | avocado cut in half with the pit in one half |
| 40 | `mango.png` | 芒果 | ripe mango |
| 41 | `peanut_butter.png` | 花生酱（含盐） | open plain unlabeled glass jar of peanut butter |
| 42 | `almonds.png` | 杏仁 | small heap of whole almonds with ribbed brown skin |
| 43 | `walnuts.png` | 核桃 | pair of walnuts in their shells, one cracked open showing the wrinkled kernel |
| 44 | `cashews.png` | 腰果（生） | small heap of curved cream-colored cashews |
| 45 | `olive_oil.png` | 橄榄油 | small plain unlabeled glass bottle of golden olive oil |
| 46 | `pumpkin.png` | 南瓜（煮熟） | two steamed wedges of orange pumpkin with dark green rind |
| 47 | `soft_tofu.png` | 嫩豆腐 | block of soft silken white tofu with a very smooth glossy surface, on a small plain white ceramic dish |
| 48 | `asparagus.png` | 芦笋（生） | small bundle of green asparagus spears |
| 49 | `cauliflower.png` | 菜花（生） | head of white cauliflower with green leaves at the base |
| 50 | `napa_cabbage.png` | 大白菜（生） | head of napa cabbage with pale green crinkly leaves and white stems |
| 51 | `green_beans.png` | 四季豆（生） | small bunch of green beans |
| 52 | `white_mushroom.png` | 白蘑菇（生） | pair of white button mushrooms |
| 53 | `pear.png` | 梨 | green-yellow pear with a stem |
| 54 | `beef_shank.png` | 牛腱子（瘦肉，炖） | small overlapping row of three thick slices of braised beef shank with visible tendon marbling |
| 55 | `turkey_breast.png` | 火鸡胸肉（烤） | small overlapping row of three slices of roasted turkey breast, pale meat with a golden-brown edge |
| 56 | `enoki.png` | 金针菇（生） | bundle of long thin white enoki mushrooms with tiny round caps |
| 57 | `celery.png` | 西芹（生） | bunch of green celery stalks with leaves |
| 58 | `ground_beef.png` | 牛肉末 90%瘦（炒熟） | small heap of cooked crumbled lean ground beef, evenly browned small crumbles |
| 59 | `tilapia.png` | 罗非鱼（熟） | cooked skinless tilapia fish fillet, one long flat tapered white fillet with a groove along the middle and lightly golden edges |
| 60 | `egg_white.png` | 蛋清（生） | pair of peeled hard-boiled egg white halves with the yolk removed, smooth white with an empty round hollow in the middle |
| 61 | `green_peas.png` | 青豆（生） | small heap of round bright green shelled garden peas |
| 62 | `wood_ear.png` | 木耳（水发） | small cluster of soaked black wood ear mushrooms, dark brown ruffled ear-shaped pieces |
| 63 | `winter_melon.png` | 冬瓜（煮熟） | thick round cross-section slice of winter melon (wax gourd) with dark green rind, white flesh and pale seeds in the center |
| 64 | `bean_sprouts.png` | 绿豆芽 | small heap of white mung bean sprouts with pale yellow heads |
| 65 | `pineapple.png` | 菠萝 | pineapple with its green leafy crown |
| 66 | `mantou.png` | 馒头 | pair of plain round white Chinese steamed buns (mantou), smooth soft domed tops（另加 no plate, no steamer basket） |
| 67 | `whole_wheat_tortilla.png` | 全麦薄饼 | stack of three soft round whole wheat flour tortillas, the top one folded in half, light brown with a few darker toasted spots |
| 68 | `yogurt.png` | 原味酸奶（低脂） | short plain clear glass jar without any label, filled to the top with smooth white plain yogurt, with a small swirl on the surface |

## 过敏卡片的大图（9 张）

过敏页每张卡片一张大图，放在 `apps/mobile/assets/allergens/<过敏原>.png`，在 `apps/mobile/src/assistant/allergen-images.ts` 里登记。和上面的 68 张分开放，因为尺寸和底色不同，芝麻也不是食物库里的食物。

- **720 × 720**，255 色加一个底色，每张约 100 KB，共 1 MB。食物同样占 76%
- 底色是卡片的纸色 `#F4F1EA`（`tokens.color.paper`），不是白色，所以卡片上看不到方框。改了这个颜色要重新生成
- 用原图和 `food-images-gpt/to-card.py` 生成：`python3 to-card.py <输出文件夹> peanut_butter=peanut walnuts=tree_nut greek_yogurt=milk egg=egg salmon=fish shrimp=shellfish edamame=soy whole_wheat_bread=wheat sesame=sesame`
- 芝麻是 2026-12-24 新生成的，参考图用奇亚籽。提示词把开头换成 `A single small neat pile of toasted golden sesame seeds, individual teardrop-shaped seeds clearly visible,`，其余和上面一样

## USDA 没有的食物

USDA SR Legacy 里没有的中国常见食物（馒头、千张、山药、杏鲍菇、水发木耳、空心菜、油麦菜、娃娃菜、火龙果），营养数据用《中国食物成分表》，写在 `apps/api/data/cn-foods.csv`：每 100 克的热量和营养素（空着表示未知，存 NULL，不写 0）、一个份量（如 `1 medium`, 100 克）、`reference` 列写明数字出自哪个条目。`food:import` 会把它们和 USDA 食物一起导入，来源记为 `cn_fct`，食物页显示「数据来源：中国食物成分表」。`category` 填一个 USDA 分类名（馒头填 `Baked Products`），这样盘子分格和「早餐、加餐只推荐轻食」的规则把它当作同类 USDA 食物处理。这些食物排在食物库每组的最后；现在食物库里有馒头和木耳两种（USDA 只有干木耳，每 100 克 284 千卡，按泡发后的重量记会多算约 10 倍，所以用中国数据的「水发」，27 千卡）。

馒头：223 千卡、蛋白质 7 克、碳水 47 克、脂肪 1.1 克（每 100 克，《中国食物成分表》馒头均值，经香港食物安全中心的营养资料核对）；膳食纤维、糖、钠没有核实，暂时为空。一个中等馒头按 100 克算。

另外 8 种是 2026-12-24 加的，数字查自中国疾控中心营养与健康所的[食物营养成分查询平台](https://nlc.chinanutri.cn/fq/)，每种食物的页面地址写在 `reference` 列：

- 平台的能量单位是千焦，除以 4.184 换算成千卡
- 平台没有份量，「1 份」是我们自己估的：千张 50 克，其余 100 克
- **平台写明数据未经许可不能用于商业目的。** App 要收费或商业上线之前，得先取得许可，或者换数据来源

## 有数据但没放进图片网格的食物

- **2026-12-25 精简时去掉的 41 种**：都能搜到，标准见上面「哪些食物进食物库」。其中馒头 2026-12-26 又放回来了
- **全麦意面**：能搜到。2026-12-26 负责人让换成馒头
- **茅屋奶酪**：能搜到。2026-12-24 配过图，负责人看过后让从食物库去掉
- **千张**：能搜到。2026-12-24 配过图，负责人看过后让从食物库去掉。名字容易混：很多地方叫它豆皮、豆腐皮，而中国的食物成分表里「豆腐皮」是另一种食物（豆浆表面揭起来晒干的皮，每 100 克 1720 千焦，约 411 千卡，千张是 261 千卡）。App 里搜「豆皮」「豆腐皮」得到的是千张，晒干的那种没有收录
- **藜麦、鹰嘴豆、奇亚籽**：能搜到。原来在食物库里，2026-12-24 负责人让去掉
- **西冷牛排**：能搜到。2026-12-25 负责人让换成平常吃的牛肉。「牛肉（瘦肉，熟）」用 USDA 各部位瘦牛肉的平均值（NDB 13364），不代表某一个部位
- **米饼**：能搜到。它的 USDA 分类是零食（`Snacks`），不符合任何一组的条件，配了图也不会显示
- **油麦菜、娃娃菜**等：和已有的生菜、大白菜长得太像，只能搜索
