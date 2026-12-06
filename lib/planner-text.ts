/**
 * Language tables for the browser demo planner (lib/planner.ts): templates, keyword rules and
 * reply sentences in English, Russian and Azerbaijani. Cyrillic and Azerbaijani letters are not
 * "word" characters for \b, so those rules match word stems instead.
 * Russian and Azerbaijani drafts need a native-speaker review.
 */

export type Kind = "presentation" | "essay" | "exam" | "reading" | "homework" | "project" | "application" | "personal" | "generic";
export type PlanLang = "en" | "ru" | "az";

export type PlannerText = {
  templates: Record<Kind, [string, number][]>;
  kindRules: [Kind, RegExp][];
  subjects: [string, RegExp][];
  numbers: [RegExp, number][];
  /** Task title for a recognised kind, with or without a school subject. */
  title: (kind: Kind, subject?: string) => string;
  /** Title for the i-th reading task. */
  chapter: (subject: string | undefined, i: number | null) => string;
  /** Leading words removed from a free-text task title. */
  lead: RegExp;
  urgent: RegExp;
  later: RegExp;
  feeling: RegExp;
  week: RegExp;
  greeting: RegExp;
  /** Words that split one message into separate responsibilities. */
  joiners: RegExp;
  split: RegExp;
  shortTimeOnly: RegExp;
  budget: { hours: RegExp; minutes: RegExp; half: RegExp; hour: RegExp; trigger: RegExp };
  fmt: (min: number) => string;
  fits: (used: string, budget: string, moved: number) => string;
  allFits: (budget: string) => string;
  refitIntro: (note: string) => string;
  refitOutro: (step: string, min: number) => string;
  weekDays: [string, string, number][];
  weekIntro: string;
  weekOutro: string;
  weekSubjectDay: number;
  ask: string;
  introFeeling: string;
  introPlain: string;
  split1: (n: number, total: string) => string;
  outro: (step: string, task: string, min: number) => string;
};

const ruPlural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const en: PlannerText = {
  templates: {
    presentation: [["Write the key message and 3 main points", 15], ["Draft slide titles and content", 30], ["Add visuals and tidy the design", 20], ["Rehearse out loud twice", 15]],
    essay: [["Gather sources and save key quotes", 25], ["Write a one-paragraph outline", 15], ["Draft the introduction", 25], ["Draft the body paragraphs", 40], ["Edit and proofread", 20]],
    exam: [["List the topics and rate your confidence", 10], ["Review your weakest topic with active recall", 30], ["Do a set of practice questions", 30], ["Check answers and note mistakes", 15]],
    reading: [["Skim the headings and summary", 5], ["Read and highlight key points", 20], ["Write a 5-line summary", 10]],
    homework: [["Do the first three exercises", 25], ["Finish the remaining exercises", 30], ["Check your answers", 10]],
    project: [["Define what “done” looks like", 10], ["Split it into 3 milestones", 15], ["Complete the first milestone task", 40]],
    application: [["Read the requirements and note keywords", 10], ["Update your CV for this role", 30], ["Draft the cover letter", 30], ["Proofread and submit", 15]],
    personal: [["Set a timer and start the easiest part", 10], ["Finish the main part", 20], ["Wrap up and reset for tomorrow", 5]],
    generic: [["Write down what “done” looks like", 5], ["Do the first 15-minute chunk", 15], ["Review and decide the next step", 5]],
  },
  kindRules: [
    ["presentation", /\b(presentation|slides?|speech|pitch|talk)\b/i],
    ["essay", /\b(essay|paper|report|coursework|dissertation|thesis|write|writing|article review)\b/i],
    ["exam", /\b(exams?|tests?|quiz|revise|revision|mid-?terms?|finals?|study for)\b/i],
    ["reading", /\b(chapters?|read|reading|book|articles?)\b/i],
    ["homework", /\b(assignment|homework|problem set|exercises?|worksheet|maths?|calculus|algebra)\b/i],
    ["project", /\b(project|portfolio|app|website|prototype)\b/i],
    ["application", /\b(application|apply|cv|resume|cover letter|internship|job)\b/i],
    ["personal", /\b(clean|tidy|room|laundry|gym|workout|e-?mails?|inbox|chores|groceries|shopping)\b/i],
  ],
  subjects: [
    ["Maths", /\b(maths?|calculus|algebra|statistics|stats|geometry)\b/i],
    ["English", /\benglish|literature\b/i],
    ["History", /\bhistory\b/i],
    ["Biology", /\bbiology|bio\b/i],
    ["Chemistry", /\bchemistry|chem\b/i],
    ["Physics", /\bphysics\b/i],
    ["Geography", /\bgeography\b/i],
    ["Economics", /\beconomics|econ\b/i],
    ["Computer science", /\b(computer science|coding|programming|cs)\b/i],
    ["Spanish", /\bspanish\b/i],
    ["French", /\bfrench\b/i],
    ["German", /\bgerman\b/i],
    ["Psychology", /\bpsychology|psych\b/i],
    ["Business", /\bbusiness\b/i],
    ["Art", /\bart\b/i],
  ],
  numbers: [[/\b(one|1)\b/i, 1], [/\b(two|2)\b/i, 2], [/\b(three|3)\b/i, 3], [/\b(four|4)\b/i, 4], [/\b(five|5)\b/i, 5]],
  title: (kind, subject) => {
    const noun = { presentation: "presentation", essay: "essay", exam: "exam prep", homework: "assignment", project: "project", application: "application" }[kind as string] ?? "";
    return subject ? `${subject} ${noun}` : noun.charAt(0).toUpperCase() + noun.slice(1);
  },
  chapter: (subject, i) => `${subject ? `${subject} chapter` : "Chapter"}${i ? ` ${i}` : ""}`,
  lead: /^(to|a|an|the|my)\s+/i,
  urgent: /\b(today|tonight|tomorrow|asap|urgent|due soon|in the morning|first thing)\b/i,
  later: /\b(next week|later|eventually|this weekend|next month|someday)\b/i,
  feeling: /\b(don'?t know where to start|overwhelm\w*|stress\w*|anxious|panic\w*|so much|too much|behind|procrastinat\w*|help)\b/i,
  week: /\b(plan (my|the|this) week|my week|weekly plan|this week|week ahead)\b/i,
  greeting: /^(hi|hello|hey|yo|thanks|thank you|ok|okay)\b/i,
  joiners: /\b(i have|i've got|i got|i need to|i must|i should|need to|have to|got to|also|plus|then|as well as)\b/gi,
  split: /,|;|\n|\.|\band\b|&/i,
  shortTimeOnly: /\b(only have|i only|tonight|today)\b/i,
  budget: {
    hours: /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h)\b/i,
    minutes: /(\d+)\s*(minutes?|mins?|m)\b/i,
    half: /\bhalf an hour\b/i,
    hour: /\b(an|one) hour\b/i,
    trigger: /\b(only|have|got|free|spare|available|left)\b/i,
  },
  fmt: (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  },
  fits: (used, budget, moved) => ` That fits ${used} into your ${budget}. I’ve moved ${moved} step${moved === 1 ? "" : "s"} to tomorrow.`,
  allFits: (budget) => ` Everything fits in your ${budget}.`,
  refitIntro: (note) => `No problem. Let’s fit tonight around your time. ${note}`,
  refitOutro: (step, min) => `Focus on what’s left in today’s plan and let the rest wait. Start with “${step.toLowerCase()}” (${min} min).`,
  weekDays: [
    ["Monday", "Review every deadline and pick your 3 priorities", 15],
    ["Tuesday", "Two focus sessions on the most urgent task", 50],
    ["Wednesday", "Catch up on readings and notes", 30],
    ["Thursday", "Work ahead on the next big assignment", 45],
    ["Friday", "Weekly review: what got done, what moves", 15],
  ],
  weekSubjectDay: 1,
  weekIntro: "Here’s a balanced week. Big work goes early, and Friday is for catching your breath and reviewing.",
  weekOutro: "Start Monday with the 15-minute review. Once you know your priorities, the rest of the week gets easier. You can adjust this plan whenever you need.",
  ask: "Tell me what’s on your plate, like assignments, deadlines or anything you keep putting off, and I’ll turn it into small, timed steps.",
  introFeeling: "That’s a lot at once, and it’s okay to feel stuck. Let’s make it manageable. ",
  introPlain: "Got it. Let’s organise everything. ",
  split1: (n, total) => `I’ve split ${n === 1 ? "this" : `your ${n} responsibilities`} into small steps: about ${total} of focus.`,
  outro: (step, task, min) => `One step at a time. Start with “${step.toLowerCase()}” for “${task}” (${min} min). You can adjust this plan whenever you need.`,
};

const ru: PlannerText = {
  templates: {
    presentation: [["Сформулировать главную мысль и 3 тезиса", 15], ["Набросать заголовки и текст слайдов", 30], ["Добавить картинки и привести дизайн в порядок", 20], ["Дважды прорепетировать вслух", 15]],
    essay: [["Собрать источники и выписать ключевые цитаты", 25], ["Написать план в один абзац", 15], ["Написать черновик вступления", 25], ["Написать основную часть", 40], ["Отредактировать и вычитать", 20]],
    exam: [["Выписать темы и оценить, насколько уверенно их знаете", 10], ["Повторить самую слабую тему с активным припоминанием", 30], ["Решить набор тренировочных заданий", 30], ["Проверить ответы и записать ошибки", 15]],
    reading: [["Просмотреть заголовки и краткое содержание", 5], ["Прочитать и выделить главное", 20], ["Написать конспект в 5 строк", 10]],
    homework: [["Сделать первые три упражнения", 25], ["Закончить остальные упражнения", 30], ["Проверить ответы", 10]],
    project: [["Описать, как выглядит „готово“", 10], ["Разбить на 3 этапа", 15], ["Сделать задачу первого этапа", 40]],
    application: [["Прочитать требования и выписать ключевые слова", 10], ["Обновить резюме под эту позицию", 30], ["Написать черновик сопроводительного письма", 30], ["Вычитать и отправить", 15]],
    personal: [["Поставить таймер и начать с самого простого", 10], ["Сделать основную часть", 20], ["Завершить и подготовиться к завтра", 5]],
    generic: [["Записать, как выглядит „готово“", 5], ["Сделать первый отрезок на 15 минут", 15], ["Подвести итог и выбрать следующий шаг", 5]],
  },
  kindRules: [
    ["presentation", /(презентац|слайд|доклад|выступлен|речь|питч)/i],
    ["essay", /(эссе|сочинен|реферат|курсов|диплом|статью|написать|отч[её]т)/i],
    ["exam", /(экзамен|контрольн|тест|зач[её]т|сесси|подготов\S* к|повтор)/i],
    ["reading", /(глав|прочитать|читать|чтени|книг|параграф)/i],
    ["homework", /(домашк|домашн|задани|задач|упражнен|математик|алгебр|геометри)/i],
    ["project", /(проект|портфолио|приложени|сайт|прототип)/i],
    ["application", /(заявк|резюме|сопроводит|стажировк|вакан|работу)/i],
    ["personal", /(убрать|уборк|комнат|стирк|спортзал|трениров|почт|письм|покупк|продукт)/i],
  ],
  subjects: [
    ["Математика", /(математик|алгебр|геометри|статистик|матан)/i],
    ["Английский", /(английск|литератур)/i],
    ["История", /истори/i],
    ["Биология", /биолог/i],
    ["Химия", /хими/i],
    ["Физика", /физик/i],
    ["География", /географ/i],
    ["Экономика", /экономик/i],
    ["Информатика", /(информатик|программирован|код)/i],
    ["Испанский", /испанск/i],
    ["Французский", /французск/i],
    ["Немецкий", /немецк/i],
    ["Психология", /психолог/i],
    ["Русский язык", /русск/i],
    ["Азербайджанский", /азербайджанск/i],
  ],
  numbers: [[/(^|\s)(одн\S*|1)(\s|$)/i, 1], [/(^|\s)(дв[еау]\S*|2)(\s|$)/i, 2], [/(^|\s)(тр[иеё]\S*|3)(\s|$)/i, 3], [/(^|\s)(четыр\S*|4)(\s|$)/i, 4], [/(^|\s)(пят\S*|5)(\s|$)/i, 5]],
  title: (kind, subject) => {
    const noun = { presentation: "Презентация", essay: "Эссе", exam: "Подготовка к экзамену", homework: "Задание", project: "Проект", application: "Заявка" }[kind as string] ?? "";
    return subject ? `${subject}: ${low(noun)}` : noun;
  },
  chapter: (subject, i) => `${subject ? `${subject}, глава` : "Глава"}${i ? ` ${i}` : ""}`,
  lead: /^(чтобы|мою|мой|моё|мои|ещё|еще)\s+/i,
  urgent: /(сегодня|вечером|завтра|срочно|скоро сдавать|утром|первым делом)/i,
  later: /(следующ\S* недел|потом|позже|когда-нибудь|на выходных|в следующем месяце)/i,
  feeling: /(не знаю|с чего начать|перегруж|стресс|тревож|паник|так много|слишком много|отста|прокрастин|помоги)/i,
  week: /(план\S* (мою |эту |на )?недел|мою неделю|на эту неделю|недельный план|эт\S* недел)/i,
  greeting: /^(привет|здравствуй|хай|спасибо|ок|окей|ладно)/i,
  joiners: /(у меня есть|у меня|мне нужно|мне надо|нужно|надо|должен|должна|ещё|еще|также|плюс|потом)/gi,
  split: /,|;|:|\n|\.|\sи\s|&/i,
  shortTimeOnly: /(только|сегодня|вечером)/i,
  budget: {
    hours: /(\d+(?:[.,]\d+)?)\s*(час|ч(?![а-яё]))/i,
    minutes: /(\d+)\s*(минут|мин)/i,
    half: /полчаса/i,
    hour: /(^|\s)(один |всего |только )?час(\s|$|[.,!:;])/i,
    trigger: /(только|всего|есть|свобод|остал)/i,
  },
  fmt: (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} ч ${m} мин` : `${h} ч`) : `${m} мин`;
  },
  fits: (used, budget, moved) => ` В ваши ${budget} помещается ${used}. ${moved} ${ruPlural(moved, "шаг перенесён", "шага перенесены", "шагов перенесены")} на завтра.`,
  allFits: (budget) => ` Всё помещается в ваши ${budget}.`,
  refitIntro: (note) => `Без проблем. Подстроим вечер под ваше время. ${note}`,
  refitOutro: (step, min) => `Сосредоточьтесь на том, что осталось на сегодня, остальное подождёт. Начните с шага «${low(step)}» (${min} мин).`,
  weekDays: [
    ["Понедельник", "Просмотреть все дедлайны и выбрать 3 приоритета", 15],
    ["Вторник", "Две фокус-сессии на самую срочную задачу", 50],
    ["Среда", "Догнать чтение и конспекты", 30],
    ["Четверг", "Поработать на опережение над следующим большим заданием", 45],
    ["Пятница", "Итоги недели: что сделано, что переносится", 15],
  ],
  weekSubjectDay: 1,
  weekIntro: "Вот сбалансированная неделя. Крупная работа идёт в начале, а пятница для передышки и подведения итогов.",
  weekOutro: "Начните понедельник с 15-минутного обзора. Когда приоритеты ясны, остальная неделя даётся легче. План можно изменить в любой момент.",
  ask: "Расскажите, что у вас на очереди: задания, дедлайны или то, что вы всё время откладываете. Я разобью это на небольшие шаги со временем.",
  introFeeling: "Это много сразу, и застрять в такой ситуации нормально. Давайте сделаем это посильным. ",
  introPlain: "Понял. Давайте всё упорядочим. ",
  split1: (n, total) => `Я разбил ${n === 1 ? "это" : `ваши ${n} ${ruPlural(n, "дело", "дела", "дел")}`} на небольшие шаги: примерно ${total} фокуса.`,
  outro: (step, task, min) => `По одному шагу. Начните с шага «${low(step)}» для «${task}» (${min} мин). План можно изменить в любой момент.`,
};

const az: PlannerText = {
  templates: {
    presentation: [["Əsas fikri və 3 əsas məqamı yaz", 15], ["Slaydların başlıqlarını və mətnini qaralama et", 30], ["Şəkillər əlavə et və dizaynı səliqəyə sal", 20], ["İki dəfə ucadan məşq et", 15]],
    essay: [["Mənbələri topla və əsas sitatları saxla", 25], ["Bir abzaslıq plan yaz", 15], ["Girişin qaralamasını yaz", 25], ["Əsas hissənin qaralamasını yaz", 40], ["Redaktə et və yoxla", 20]],
    exam: [["Mövzuları yaz və hər birini nə qədər bildiyini qiymətləndir", 10], ["Ən zəif mövzunu aktiv xatırlama ilə təkrarla", 30], ["Bir dəst məşq sualı həll et", 30], ["Cavabları yoxla və səhvləri qeyd et", 15]],
    reading: [["Başlıqlara və xülasəyə göz gəzdir", 5], ["Oxu və əsas məqamları qeyd et", 20], ["5 sətirlik xülasə yaz", 10]],
    homework: [["İlk üç tapşırığı et", 25], ["Qalan tapşırıqları bitir", 30], ["Cavablarını yoxla", 10]],
    project: [["“Hazırdır” nə demək olduğunu müəyyən et", 10], ["3 mərhələyə böl", 15], ["Birinci mərhələnin işini tamamla", 40]],
    application: [["Tələbləri oxu və açar sözləri qeyd et", 10], ["CV-ni bu vəzifəyə uyğunlaşdır", 30], ["Müşayiət məktubunun qaralamasını yaz", 30], ["Yoxla və göndər", 15]],
    personal: [["Taymer qur və ən asan hissədən başla", 10], ["Əsas hissəni bitir", 20], ["Yekunlaşdır və sabaha hazırlaş", 5]],
    generic: [["“Hazırdır” nə demək olduğunu yaz", 5], ["İlk 15 dəqiqəlik hissəni et", 15], ["Nəticəyə bax və növbəti addımı seç", 5]],
  },
  kindRules: [
    ["presentation", /(təqdimat|slayd|çıxış|nitq|məruzə)/i],
    ["essay", /(esse|inşa|referat|kurs işi|diplom|məqalə|yazmaq|hesabat)/i],
    ["exam", /(imtahan|test|sınaq|quiz|kollokvium|təkrar|hazırlaş)/i],
    ["reading", /(fəsil|oxu|kitab|paraqraf)/i],
    ["homework", /(ev tapşırı|tapşırıq|məsələ|çalışma|riyaziyyat|cəbr|həndəsə)/i],
    ["project", /(layihə|portfolio|portfel|tətbiq|sayt|prototip)/i],
    ["application", /(müraciət|ərizə|cv|rezyume|müşayiət məktub|təcrübə proqram|vakansiya|iş üçün)/i],
    ["personal", /(təmizl|səliqə|otaq|paltar|idman|məşq|e-?poçt|məktub|alış-veriş|bazarlıq)/i],
  ],
  subjects: [
    ["Riyaziyyat", /(riyaziyyat|cəbr|həndəsə|statistika)/i],
    ["İngilis dili", /(ingilis|ədəbiyyat)/i],
    ["Tarix", /tarix/i],
    ["Biologiya", /biologiya/i],
    ["Kimya", /kimya/i],
    ["Fizika", /fizika/i],
    ["Coğrafiya", /coğrafiya/i],
    ["İqtisadiyyat", /iqtisad/i],
    ["İnformatika", /(informatika|proqramlaşdırma|kod)/i],
    ["İspan dili", /ispan/i],
    ["Fransız dili", /fransız/i],
    ["Alman dili", /alman/i],
    ["Psixologiya", /psixologiya/i],
    ["Rus dili", /(^|\s)rus/i],
    ["Azərbaycan dili", /azərbaycan dili/i],
  ],
  numbers: [[/(^|\s)(bir|1)(\s|$)/i, 1], [/(^|\s)(iki|2)(\s|$)/i, 2], [/(^|\s)(üç|3)(\s|$)/i, 3], [/(^|\s)(dörd|4)(\s|$)/i, 4], [/(^|\s)(beş|5)(\s|$)/i, 5]],
  title: (kind, subject) => {
    const noun = { presentation: "Təqdimat", essay: "Esse", exam: "İmtahana hazırlıq", homework: "Tapşırıq", project: "Layihə", application: "Müraciət" }[kind as string] ?? "";
    return subject ? `${subject}: ${noun.charAt(0).toLocaleLowerCase("az") + noun.slice(1)}` : noun;
  },
  chapter: (subject, i) => `${subject ? `${subject}, fəsil` : "Fəsil"}${i ? ` ${i}` : ""}`,
  lead: /^(mənim|bir|həm də)\s+/i,
  urgent: /(bu gün|bu axşam|sabah|təcili|tezliklə|səhər|ilk növbədə)/i,
  later: /(gələn həftə|sonra|nə vaxtsa|həftəsonu|gələn ay)/i,
  feeling: /(haradan başlayacağımı bilmirəm|nədən başlayım|yorulmuşam|stress|narahat|panika|çox şey|həddindən çox|geri qalmışam|təxirə sal|kömək)/i,
  week: /(həftəmi|həftəni planla|həftəlik plan|bu həftə)/i,
  greeting: /^(salam|sağ ol|təşəkkür|ok|oldu|yaxşı)/i,
  joiners: /(məndə|mənim|lazımdır|lazım|etməliyəm|həm də|həmçinin|üstəlik|sonra|bir də)/gi,
  split: /,|;|:|\n|\.|\svə\s|&/i,
  shortTimeOnly: /(yalnız|cəmi|bu gün|bu axşam)/i,
  budget: {
    hours: /(\d+(?:[.,]\d+)?)\s*(saat|s\b)/i,
    minutes: /(\d+)\s*(dəqiqə|dəq)/i,
    half: /yarım saat/i,
    hour: /(^|\s)(bir|cəmi|yalnız) saat/i,
    trigger: /(yalnız|cəmi|var|boş|qalıb|vaxtım)/i,
  },
  fmt: (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} saat ${m} dəq` : `${h} saat`) : `${m} dəq`;
  },
  fits: (used, budget, moved) => ` ${budget} vaxtına ${used} sığır. ${moved} addımı sabaha keçirdim.`,
  allFits: (budget) => ` Hamısı ${budget} vaxtına sığır.`,
  refitIntro: (note) => `Problem yoxdur. Axşamı vaxtına uyğunlaşdıraq. ${note}`,
  refitOutro: (step, min) => `Bu günün planında qalanlara fokuslan, qalanı gözləyə bilər. “${step}” addımı ilə başla (${min} dəq).`,
  weekDays: [
    ["Bazar ertəsi", "Bütün son tarixlərə bax və 3 prioritet seç", 15],
    ["Çərşənbə axşamı", "Ən təcili işə iki fokus sessiyası", 50],
    ["Çərşənbə", "Oxunacaqları və qeydləri tamamla", 30],
    ["Cümə axşamı", "Növbəti böyük tapşırıq üzərində qabaqcadan işlə", 45],
    ["Cümə", "Həftənin yekunu: nə edildi, nə keçir", 15],
  ],
  weekSubjectDay: 1,
  weekIntro: "Budur, balanslı bir həftə. Böyük işlər əvvələ düşür, cümə isə nəfəs dərmək və yekun vurmaq üçündür.",
  weekOutro: "Bazar ertəsini 15 dəqiqəlik baxışla başla. Prioritetlər aydın olanda həftənin qalanı asanlaşır. Planı istədiyin vaxt dəyişə bilərsən.",
  ask: "Nə işlərin var, yaz: tapşırıqlar, son tarixlər və ya hey təxirə saldığın şeylər. Mən onları vaxtı göstərilmiş kiçik addımlara bölərəm.",
  introFeeling: "Bu, bir anda çoxdur və ilişib qalmaq normaldır. Gəl bunu idarə olunan edək. ",
  introPlain: "Aydındır. Gəl hər şeyi qaydaya salaq. ",
  split1: (n, total) => `${n === 1 ? "Bunu" : `${n} işi`} kiçik addımlara böldüm: təxminən ${total} fokus.`,
  outro: (step, task, min) => `Addım-addım. “${task}” üçün “${step}” addımı ilə başla (${min} dəq). Planı istədiyin vaxt dəyişə bilərsən.`,
};

export const PLANNER_TEXT: Record<PlanLang, PlannerText> = { en, ru, az };
