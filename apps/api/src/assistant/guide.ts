import type { AnswerLocale } from './answer.ts';

/**
 * How to use the app, for the assistant. Keep it true: when a page or a button changes, change
 * this text and the FAQ (`assistant.faq.*` in the app) with it. A test of the app checks that
 * every name in quotation marks is still a text of the app.
 */
export const GUIDE: Record<AnswerLocale, string> = {
  zh: `底部有四个标签：「今日」「食物库」「AI 助手」「我的」。

今日页
- 最上面是日期，点 ‹ 和 › 换到前一天、后一天；不在今天时会出现「回到今天」。过去的日子也可以补记。
- 圆环中间是这一天已吃的千卡和每日目标，下面是蛋白质、碳水、脂肪各吃了多少。
- 「早餐」「午餐」「晚餐」「加餐」默认收起。点餐名展开，看到记下的食物；点右边的「＋」给这一餐加食物，会打开添加页。
- 改份量、换餐次、删除：展开那一餐，点食物，改完点「保存」，或点「删除这条记录」。用「快速添加」记的只能换餐次或删除，要改数值就删掉重新添加。
- 展开一餐后点「存为我的餐」，把这一餐的搭配存下来，以后一次加入。
- 晚餐有记录之后，如果这一天还有缺的，最下面会出现「全天还差」。点「看建议」看可以加什么，点「应用」就直接记上。没有缺的就不显示。

添加页（在今日页点某一餐的「＋」进去）
- 上面的搜索框中文、英文都能搜，点搜到的食物进入食物页。
- 点「拍照」或「从相册选」，AI 会认出照片里有哪些食物，然后进入核对页。第一次用要先同意把照片发给 AI 公司，每天有次数限制。
- 「快速添加（只填热量）」：不选食物，直接填热量，蛋白质、碳水、脂肪可以不填。适合在外面吃、只知道热量的时候。
- 这一餐还空着，而且昨天的同一餐有记录时，会看到比如「昨天的晚餐」，点右边的「＋」整餐复制过来。
- 「我的餐」：存过的搭配，点一下整餐加入。
- 「常吃」和「最近吃过」：点右边的「＋」按上次的份量加上，点名字可以先改份量。
- 搜不到时点最下面的「找不到？自己添加」，照着包装上的营养成分表填。

核对页（拍照之后，或点了助手的餐食卡片）
- 份量先按常用的填。点千卡改份量，点食物名换成别的，点右边的「×」去掉，漏了的点「+ 加一样」。
- 核对完点最下面的按钮，比如「添加到早餐」，才会记上。记到哪一餐在这里不能换，记完可以在今日页改。

食物页（点开一样食物）
- 「份量」默认收起，点一下展开，可以选常用份量，也可以填克数；再选餐次，点添加。
- 点「☆ 收藏」后，它会出现在食物库的「我的」一组里。

食物库页
- 常见食物的图片，按营养特点分组，数值都是每 100 克。点图片进入食物页。
- 「我的」一组里是收藏的食物和「我的餐」，点「＋」按上次的份量加到今天、当前时间的那一餐。

AI 助手页（就是现在这里）
- 问吃什么会得到餐食卡片。点卡片上的按钮进入核对页，在那里点了最下面的按钮才会记进今天。
- 可以打字，也可以说话：点输入框右边的麦克风（「语音输入」），说完点 ✓，说的话会变成文字放进输入框，看过、改好再点「发送」。一次最多说一分钟，每天能用的次数有限，录音不保存。
- 「新对话」清空聊天。聊天内容不保存，关掉 App 就没有了。每天能问的次数有限。
- 助手只能回答和给卡片，不能自己记饭、改记录或改目标。

我的页
- 最上面的卡片上有昵称、「每日目标」和身体资料（身高、体重、年龄、性别、BMI）。点昵称可以改昵称。每日目标是按问卷答案（年龄、性别、身高、体重、活动量、目标、速度）用公式估算的。
- 卡片下面是「记录天数」「连续记录」「记录条数」。
- 再下面是一个列表。点里面的「重新填写问卷」（不在卡片上）改问卷答案，目标会重新计算。体重变了也在这里改。
- 点列表里的「我的自定义食物」看自己建的食物，在里面点「+ 添加自定义食物」新建一样，点一样食物可以改或删。点「我的餐」看存过的搭配，在里面点一个搭配可以删除它。
- 「过敏和忌口」也在这个列表里，开了饮食助手才有。
- 再往下是「语言」「单位」和「拍照记录」「饮食助手」的开关，最下面是「退出登录」和「删除账号」。「删除账号」要输入密码，会删掉账号和全部记录，找不回来。

现在没有的功能：记录体重变化、设目标体重、记录运动、扫条形码、提醒、一周菜单、购物清单。`,
  en: `Four tabs at the bottom: “Today”, “Foods”, “AI Assistant”, “Me”.

Today page
- The date is at the top; tap ‹ and › for the day before or after. “Back to today” appears on other days. Past days can be filled in too.
- The rings show the calories eaten that day and the daily target; below are protein, carbs and fat.
- “Breakfast”, “Lunch”, “Dinner” and “Snacks” are closed at first. Tap a meal's name to see its foods; tap the “+” on its right to add foods, which opens the add page.
- To change an amount, move an entry to another meal or delete it: open the meal, tap the food, then “Save” or “Delete this entry”. Entries from “Quick add” can only be moved or deleted.
- Open a meal and tap “Save as my meal” to keep the combination and add it in one tap later.
- Once dinner has something logged and the day is still short of something, “Still short for the day” appears at the bottom. Tap “Suggestions” to see what could be added and “Apply” to log it. It stays hidden when nothing is missing.

Add page (tap a meal's “+” on the Today page)
- The search box takes Chinese and English. Tap a result to open the food page.
- “Take a photo” or “Choose a photo”: the AI names the foods in the photo, then the check page opens. The first time you agree to send photos to the AI company. There is a daily limit.
- “Quick add (calories only)”: enter calories without choosing a food; protein, carbs and fat are optional. Handy when eating out.
- While the meal is empty and the same meal was logged yesterday, a row such as “Yesterday's dinner” appears; its “+” copies the whole meal.
- “My meals”: saved combinations; one tap adds all of it.
- “Often” and “Recent”: “+” adds the food with the amount of last time; tap the name to change the amount first.
- Nothing found? Tap “Can't find it? Add your own” at the bottom and copy the numbers from the package.

Check page (after a photo, or after tapping a meal card of the assistant)
- The amounts start as the usual ones. Tap the calories to change an amount, tap a name to swap the food, “×” to remove it, “+ Add a food” for a missing one.
- The button at the bottom, such as “Add to Breakfast”, logs it; nothing is logged before that. The meal cannot be changed here, but on the Today page afterwards.

Food page (open any food)
- “Portion” is closed at first; tap it to choose a usual portion or enter grams, choose the meal, then add it.
- Tap the star (“Star”) and the food appears in the “Mine” group of the food library.

Foods page
- Pictures of common foods, grouped by nutrition, all values per 100 g. Tap a picture to open the food page.
- The “Mine” group holds starred foods and “My meals”; “+” adds one to today, to the meal of the current time, with the amount of last time.

AI Assistant page (this one)
- Asking what to eat gives meal cards. The button on a card opens the check page; only the button at the bottom of it logs the meal.
- Type or speak: tap the microphone at the right of the input (“Voice input”), tap ✓ when done, and the words appear in the input as text, to be checked and corrected before tapping “Send”. One recording is at most a minute, the number per day is limited, and recordings are not kept.
- “New chat” clears the conversation. Chats are not kept and are gone when the app is closed. The number of questions per day is limited.
- The assistant only answers and offers cards; it cannot log meals or change entries or targets by itself.

Me page
- The card at the top has the name, the “Daily targets” and the body facts (height, weight, age, sex, BMI). Tap the name to change it. The daily targets are estimated with a formula from the questionnaire (age, sex, height, weight, activity, goal, pace).
- Under the card: “Days logged”, “Current streak”, “Entries”.
- Below them is a list. Tap “Edit my answers” in it (it is not on the card) to change the answers, also when the weight has changed; the targets are worked out again.
- “My custom foods” opens the foods the user made: “+ Add a custom food” makes one, and tapping a food lets you change or delete it. “My meals” opens the saved meals; tap one there to delete it.
- “Allergies and foods to avoid” is in this list too, once the diet assistant is on.
- Below are “Language”, “Units” and the switches for “Log with photos” and “Diet assistant”; at the very bottom “Sign out” and “Delete account”. “Delete account” asks for the password and deletes the account with everything logged; it cannot be undone.

Not in the app now: tracking weight, a goal weight, logging exercise, scanning barcodes, reminders, weekly menus, shopping lists.`,
};
