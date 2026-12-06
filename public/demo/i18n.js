/*
 * Russian and Azerbaijani for the interactive tour (public/demo/index.html).
 * The tour renders English; this layer replaces visible text and text attributes after every render,
 * using exact phrases and number patterns. The Plans screen and the simulated checkout are left in
 * English (marked data-i18n-skip) until the owner approves changes around payments.
 * Language: ?lang=, then the site's NEXT_LOCALE cookie, then the browser language, else English.
 * Drafts: need a native-speaker review.
 */
(() => {
  const pick = (v) => (v === "ru" || v === "az" ? v : null);
  const cookie = (document.cookie.match(/(?:^|; )NEXT_LOCALE=([a-z]+)/) || [])[1];
  const LANG = pick(new URLSearchParams(location.search).get("lang")) || pick(cookie) || pick((navigator.language || "").slice(0, 2)) || "en";
  window.ZERLAY_LANG = LANG;
  if (LANG === "en") return;
  document.documentElement.lang = LANG;

  const RU = {
    "Try ZERLAY · Interactive demo": "ZERLAY · Интерактивное демо",
    "Interactive demo.": "Интерактивное демо.",
    "Sample data that stays in your browser. Nothing is saved to an account, and the coach uses a simple built-in planner.": "Пример данных, который остаётся в вашем браузере. Ничего не сохраняется в аккаунт, а коуч использует простой встроенный планировщик.",
    "Reset demo": "Сбросить демо", "Create your free account": "Создать бесплатный аккаунт",
    "Main navigation": "Основная навигация", "Work": "Работа", "Progress": "Прогресс", "Account": "Аккаунт",
    "Home": "Главная", "Tasks": "Задачи", "AI Coach": "AI-коуч", "Coach": "Коуч", "Focus Mode": "Режим фокуса", "Focus": "Фокус",
    "Challenges": "Челленджи", "Rewards Store": "Магазин наград", "Analytics": "Аналитика", "Profile": "Профиль", "Plans": "Тарифы", "Galaxy": "Галактика",
    "Streak": "Серия", "XP balance": "Баланс XP",
    "Beginner": "Новичок", "Starter": "Стартер", "Builder": "Строитель", "Achiever": "Достигатор", "Performer": "Исполнитель", "Advanced": "Продвинутый", "Expert": "Эксперт", "Master": "Мастер", "Elite": "Элита", "Legend": "Легенда",
    "Top level": "Высший уровень",
    "Good to see you, Aysel": "Рады вас видеть, Айсель", "Other apps help you plan. ZERLAY helps you execute.": "Другие приложения помогают планировать. ZERLAY помогает делать.",
    "Plan my day": "Спланируй мой день", "Today’s progress": "Прогресс за сегодня", "Open tasks": "Открытые задачи", "Focus sessions": "Фокус-сессии", "Achievements": "Достижения",
    "New · Living Galaxy": "Новое · Живая галактика", "Turn focus into light: earn XP in a 15-second demo sprint and wake up your first beacon.": "Превратите фокус в свет: получите XP в 15-секундном демо-спринте и разбудите свой первый маяк.",
    "Try it": "Попробовать", "Today": "Сегодня", "All tasks": "Все задачи", "No tasks yet.": "Задач пока нет.", "Do this next": "Сделайте это следующим",
    "Start in Execution Mode": "Начать в режиме выполнения", "This week": "Эта неделя",
    "XP comes from focus sessions: start the timer on a task and earn XP when it finishes. Ticking a task off doesn’t pay XP.": "XP дают фокус-сессии: запустите таймер на задаче и получите XP, когда он закончится. За отметку задачи XP не начисляется.",
    "Add a task, e.g. Prepare biology presentation": "Добавьте задачу, напр. Подготовить презентацию по биологии",
    "Priority": "Приоритет", "Difficulty": "Сложность", "Medium priority": "Средний приоритет", "High priority": "Высокий приоритет", "Low priority": "Низкий приоритет",
    "Medium · 20 XP": "Средняя · 20 XP", "Easy · 10 XP": "Лёгкая · 10 XP", "Difficult · 40 XP": "Сложная · 40 XP", "Add task": "Добавить задачу",
    "Filter": "Фильтр", "Open": "Открытые", "Completed": "Выполненные", "All": "Все", "Nothing here. Add a task above.": "Здесь пусто. Добавьте задачу выше.",
    "Execute": "Выполнять", "high": "высокий", "medium": "средний", "low": "низкий", "easy": "лёгкая", "difficult": "сложная",
    "That task isn’t here anymore.": "Этой задачи больше нет.", "Back to tasks": "К задачам",
    "← Leave execution mode": "← Выйти из режима выполнения", "Objective": "Цель", "Your next step": "Ваш следующий шаг", "Mark step done": "Отметить шаг выполненным",
    "All steps done. Finish up and complete the task.": "Все шаги сделаны. Завершите задачу.", "No steps yet. Get a small first step, or add your own.": "Шагов пока нет. Получите маленький первый шаг или добавьте свой.",
    "Too big? Get a smaller first step": "Слишком много? Получить шаг поменьше", "Suggest a first step": "Предложить первый шаг", "All steps": "Все шаги", "Toggle step": "Переключить шаг",
    "Add a step": "Добавить шаг", "Add": "Добавить", "Complete task": "Завершить задачу",
    "Earn XP by focusing": "Получайте XP за фокус", "XP is paid when the focus timer finishes. Completing the task doesn’t pay XP.": "XP начисляется, когда заканчивается таймер фокуса. За завершение задачи XP не начисляется.",
    "Session length": "Длительность сессии", "Ready": "Готов", "Time’s up": "Время вышло",
    "Demo speed: 1 second counts as 30. In the app the timer runs in real time on the server.": "Скорость демо: 1 секунда считается за 30. В приложении таймер идёт в реальном времени на сервере.",
    "when the timer finishes": "когда таймер закончится", "Sessions of 10+ minutes earn XP": "Сессии от 10 минут приносят XP",
    "Pause": "Пауза", "Resume": "Продолжить", "Start focus": "Начать фокус", "Cancel": "Отменить", "Reset": "Сбросить",
    "Focus session completed! 🎉": "Фокус-сессия завершена! 🎉", "earned!": "получено!", "Sessions of 10 minutes or more earn XP.": "Сессии от 10 минут приносят XP.", "Continue": "Продолжить",
    "XP is paid when the timer finishes: 10 min +10, 25 min +15, 60 min +25, 90 min +35, 120 min +45. In the app the server times every session; this demo’s timer runs 30× faster.": "XP начисляется, когда таймер заканчивается: 10 мин +10, 25 мин +15, 60 мин +25, 90 мин +35, 120 мин +45. В приложении каждую сессию засекает сервер; таймер в этом демо идёт в 30 раз быстрее.",
    "Sessions": "Сессии", "This session": "Эта сессия", "Tip: pick one task first. Execution Mode keeps the timer and the task’s next step on one screen.": "Совет: сначала выберите одну задачу. В режиме выполнения таймер и следующий шаг задачи на одном экране.",
    "Describe what you need to get done. You get small steps, in order, and nothing is added until you accept it.": "Опишите, что нужно сделать. Вы получите маленькие шаги по порядку, и ничего не добавится, пока вы не согласитесь.",
    "Hi Aysel. What’s on your plate? Try:": "Привет, Айсель. Что у вас на очереди? Попробуйте:", "IELTS essay, German words and my pitch deck": "эссе IELTS, немецкие слова и мой питч-дек",
    "What should I do first?": "Что сделать сначала?", "I’m behind, help": "Я отстаю, помоги", "e.g. Biology test Friday and a history essay": "напр. тест по биологии в пятницу и эссе по истории", "Send": "Отправить",
    "You have nothing open. Add a task or tell me what’s coming up.": "Открытых задач нет. Добавьте задачу или расскажите, что впереди.",
    "Drop or move the last item if the day is short. A finished small plan beats an unfinished big one.": "Если день короткий, уберите или перенесите последний пункт. Выполненный маленький план лучше невыполненного большого.",
    "Tell me the tasks or goals in a sentence, separated by commas.": "Напишите задачи или цели одним предложением через запятую.", "Added to your tasks": "Добавлено в задачи",
    "Time-boxed goals checked against your real activity.": "Цели с ограниченным сроком, которые сверяются с вашей реальной активностью.", "Community": "Сообщество",
    "Five Today": "Пять за сегодня", "Complete 5 tasks today.": "Выполните 5 задач сегодня.", "Focus Three": "Три фокуса", "Finish 3 focus sessions.": "Завершите 3 фокус-сессии.",
    "Community Sprint": "Спринт сообщества", "Complete 10 tasks this week with everyone who joined.": "Выполните 10 задач на этой неделе вместе со всеми участниками.",
    "Claimed": "Получено", "Claim reward": "Забрать награду", "Joined": "Участвую", "Join": "Участвовать",
    "Spend XP you’ve earned. Your level and leaderboard XP don’t go down when you buy.": "Тратьте заработанный XP. Уровень и XP в рейтинге при покупке не уменьшаются.",
    "Rocket avatar": "Аватар «Ракета»", "Bolt avatar": "Аватар «Молния»", "Title: Zero Delay": "Титул: Zero Delay", "Aurora frame": "Рамка «Аврора»", "Emerald accent": "Изумрудный акцент", "Heatmap widget": "Виджет тепловой карты",
    "Owned": "Куплено", "Unlock": "Открыть",
    "From your own activity. The first six days are sample data; today updates as you complete tasks.": "По вашей активности. Первые шесть дней — пример, сегодняшний день обновляется по мере выполнения задач.",
    "Tasks this week": "Задач за неделю", "Lifetime XP": "XP за всё время", "Best day": "Лучший день", "Tasks per day": "Задачи по дням", "Activity calendar": "Календарь активности",
    "Last 4 weeks. Weekly and monthly reports are on Silver and above.": "Последние 4 недели. Еженедельные и ежемесячные отчёты — на Silver и выше.",
    "Mon": "Пн", "Tue": "Вт", "Wed": "Ср", "Thu": "Чт", "Fri": "Пт", "Sat": "Сб", "Sun": "Вс",
    "Aysel R.": "Айсель Р.", "Levels": "Уровни",
    "First Task": "Первая задача", "Complete your first task.": "Выполните первую задачу.", "10 Tasks": "10 задач", "Complete 10 tasks.": "Выполните 10 задач.",
    "First Focus Session": "Первая фокус-сессия", "Finish a focus session.": "Завершите фокус-сессию.", "Planner": "Планировщик", "Add a plan from the AI coach.": "Добавьте план от AI-коуча.",
    "First Reward": "Первая награда", "Unlock something in the store.": "Откройте что-нибудь в магазине.", "Step by Step": "Шаг за шагом", "Finish 5 steps in Execution Mode.": "Завершите 5 шагов в режиме выполнения.",
    "Finish IELTS writing task 2 draft": "Дописать черновик IELTS writing task 2", "German vocabulary: 30 words": "Немецкие слова: 30 штук", "Send startup pitch deck to mentor": "Отправить питч-дек стартапа ментору", "Math homework, chapter 6": "Домашка по математике, глава 6",
    "Read the prompt and plan 4 paragraphs": "Прочитать задание и спланировать 4 абзаца", "Write the introduction": "Написать вступление", "Write both body paragraphs": "Написать оба абзаца основной части", "Conclusion and proofread": "Заключение и вычитка",
    "Your galaxy": "Ваша галактика", "Every finished focus session brings XP. Spend it to bring a sleeping star system back to life.": "Каждая завершённая фокус-сессия приносит XP. Тратьте его, чтобы вернуть к жизни спящую звёздную систему.",
    "Demo:": "Демо:", "the sprint is shortened to 15 seconds and the XP stays in this browser. In the real app sessions start at 10 minutes and every XP is checked by the server.": "спринт сокращён до 15 секунд, а XP остаётся в этом браузере. В приложении сессии начинаются от 10 минут, и каждый XP проверяет сервер.",
    "Pick a task to focus on": "Выберите задачу для фокуса", "Add a task first.": "Сначала добавьте задачу.", "Demo sprint": "Демо-спринт", "shortened to 15 s": "сокращён до 15 с", "Focusing on:": "Фокус на:", "your task": "вашей задаче",
    "Start demo sprint": "Начать демо-спринт", "Spend your XP": "Потратьте XP", "Dawn Beacon": "Маяк Рассвета", "Beacon": "Маяк", "Dormant": "Спит", "Revive for 40 XP": "Оживить за 40 XP",
    "The first light anyone will see when the system wakes. Small, but it guides everything else home.": "Первый свет, который увидят, когда система проснётся. Маленький, но он ведёт всех домой.",
    "World restored! ✨": "Мир восстановлен! ✨", "World restored!": "Мир восстановлен!", "“Good morning! I can see you from here.”": "«Доброе утро! Я вижу тебя отсюда.»", "— Dawn Beacon": "— Маяк Рассвета",
    "In your account the galaxy has 14 worlds to wake up — planets, a station, satellites and more — and your focus streak lights the star.": "В вашем аккаунте в галактике 14 миров, которые можно разбудить — планеты, станция, спутники и другое, — а серия фокуса зажигает звезду.",
    "Do another sprint": "Ещё один спринт", "The Dawn Beacon glows warm near the star.": "Маяк Рассвета тепло светится рядом со звездой.", "A grey, sleeping star system. The Dawn Beacon is dormant.": "Серая спящая звёздная система. Маяк Рассвета спит.",
    "Task reopened. XP is only earned once per task.": "Задача снова открыта. XP за задачу начисляется только один раз.", "Task completed.": "Задача выполнена.",
    "XP comes from finished focus sessions, not from ticking tasks.": "XP дают завершённые фокус-сессии, а не отметки задач.", "Achievement unlocked:": "Получено достижение:",
    "Step done. Keep the momentum.": "Шаг сделан. Сохраняйте темп.", "Added a smaller first step.": "Добавлен шаг поменьше.", "Pause or reset the timer first.": "Сначала поставьте таймер на паузу или сбросьте его.",
    "Challenge joined.": "Вы участвуете в челлендже.", "Demo reset.": "Демо сброшено.", "Task added.": "Задача добавлена.", "Demo sprint (shortened)": "Демо-спринт (сокращённый)", "You leveled up.": "Новый уровень.",
    "plans-note": "Экран тарифов пока на английском: изменения в разделе оплаты ждут решения владельца.",
  };
  const AZ = {
    "Try ZERLAY · Interactive demo": "ZERLAY · İnteraktiv demo",
    "Interactive demo.": "İnteraktiv demo.",
    "Sample data that stays in your browser. Nothing is saved to an account, and the coach uses a simple built-in planner.": "Brauzerində qalan nümunə məlumat. Hesaba heç nə saxlanmır, kouç isə sadə daxili planlayıcıdan istifadə edir.",
    "Reset demo": "Demonu sıfırla", "Create your free account": "Pulsuz hesab yarat",
    "Main navigation": "Əsas naviqasiya", "Work": "İş", "Progress": "İrəliləyiş", "Account": "Hesab",
    "Home": "Ana səhifə", "Tasks": "Tapşırıqlar", "AI Coach": "AI kouç", "Coach": "Kouç", "Focus Mode": "Fokus rejimi", "Focus": "Fokus",
    "Challenges": "Çağırışlar", "Rewards Store": "Mükafat mağazası", "Analytics": "Analitika", "Profile": "Profil", "Plans": "Planlar", "Galaxy": "Qalaktika",
    "Streak": "Seriya", "XP balance": "XP balansı",
    "Beginner": "Yeni başlayan", "Starter": "Başlanğıc", "Builder": "Qurucu", "Achiever": "Nailiyyətçi", "Performer": "İcraçı", "Advanced": "Qabaqcıl", "Expert": "Ekspert", "Master": "Usta", "Elite": "Elit", "Legend": "Əfsanə",
    "Top level": "Ən yüksək səviyyə",
    "Good to see you, Aysel": "Səni görməyə şadıq, Aysel", "Other apps help you plan. ZERLAY helps you execute.": "Başqa tətbiqlər planlamağa kömək edir. ZERLAY isə icra etməyə.",
    "Plan my day": "Günümü planla", "Today’s progress": "Bu günün irəliləyişi", "Open tasks": "Açıq tapşırıqlar", "Focus sessions": "Fokus sessiyaları", "Achievements": "Nailiyyətlər",
    "New · Living Galaxy": "Yeni · Canlı qalaktika", "Turn focus into light: earn XP in a 15-second demo sprint and wake up your first beacon.": "Fokusu işığa çevir: 15 saniyəlik demo sprintdə XP qazan və ilk mayakını oyat.",
    "Try it": "Sına", "Today": "Bu gün", "All tasks": "Bütün tapşırıqlar", "No tasks yet.": "Hələ tapşırıq yoxdur.", "Do this next": "Növbəti bunu et",
    "Start in Execution Mode": "İcra rejimində başla", "This week": "Bu həftə",
    "XP comes from focus sessions: start the timer on a task and earn XP when it finishes. Ticking a task off doesn’t pay XP.": "XP fokus sessiyalarından gəlir: tapşırıqda taymeri başlat və bitəndə XP qazan. Tapşırığı qeyd etmək XP vermir.",
    "Add a task, e.g. Prepare biology presentation": "Tapşırıq əlavə et, məs. Biologiya təqdimatını hazırla",
    "Priority": "Prioritet", "Difficulty": "Çətinlik", "Medium priority": "Orta prioritet", "High priority": "Yüksək prioritet", "Low priority": "Aşağı prioritet",
    "Medium · 20 XP": "Orta · 20 XP", "Easy · 10 XP": "Asan · 10 XP", "Difficult · 40 XP": "Çətin · 40 XP", "Add task": "Tapşırıq əlavə et",
    "Filter": "Filtr", "Open": "Açıq", "Completed": "Tamamlanıb", "All": "Hamısı", "Nothing here. Add a task above.": "Burada heç nə yoxdur. Yuxarıda tapşırıq əlavə et.",
    "Execute": "İcra et", "high": "yüksək", "medium": "orta", "low": "aşağı", "easy": "asan", "difficult": "çətin",
    "That task isn’t here anymore.": "Bu tapşırıq artıq yoxdur.", "Back to tasks": "Tapşırıqlara qayıt",
    "← Leave execution mode": "← İcra rejimindən çıx", "Objective": "Məqsəd", "Your next step": "Növbəti addımın", "Mark step done": "Addımı bitmiş kimi qeyd et",
    "All steps done. Finish up and complete the task.": "Bütün addımlar hazırdır. Tapşırığı tamamla.", "No steps yet. Get a small first step, or add your own.": "Hələ addım yoxdur. Kiçik ilk addım al və ya özününkünü əlavə et.",
    "Too big? Get a smaller first step": "Çox böyükdür? Daha kiçik ilk addım al", "Suggest a first step": "İlk addım təklif et", "All steps": "Bütün addımlar", "Toggle step": "Addımı dəyiş",
    "Add a step": "Addım əlavə et", "Add": "Əlavə et", "Complete task": "Tapşırığı tamamla",
    "Earn XP by focusing": "Fokuslanaraq XP qazan", "XP is paid when the focus timer finishes. Completing the task doesn’t pay XP.": "XP fokus taymeri bitəndə verilir. Tapşırığı tamamlamaq XP vermir.",
    "Session length": "Sessiyanın müddəti", "Ready": "Hazır", "Time’s up": "Vaxt bitdi",
    "Demo speed: 1 second counts as 30. In the app the timer runs in real time on the server.": "Demo sürəti: 1 saniyə 30 saniyə sayılır. Tətbiqdə taymer serverdə real vaxtla işləyir.",
    "when the timer finishes": "taymer bitəndə", "Sessions of 10+ minutes earn XP": "10+ dəqiqəlik sessiyalar XP qazandırır",
    "Pause": "Dayandır", "Resume": "Davam et", "Start focus": "Fokusa başla", "Cancel": "Ləğv et", "Reset": "Sıfırla",
    "Focus session completed! 🎉": "Fokus sessiyası bitdi! 🎉", "earned!": "qazanıldı!", "Sessions of 10 minutes or more earn XP.": "10 dəqiqə və daha uzun sessiyalar XP qazandırır.", "Continue": "Davam et",
    "XP is paid when the timer finishes: 10 min +10, 25 min +15, 60 min +25, 90 min +35, 120 min +45. In the app the server times every session; this demo’s timer runs 30× faster.": "XP taymer bitəndə verilir: 10 dəq +10, 25 dəq +15, 60 dəq +25, 90 dəq +35, 120 dəq +45. Tətbiqdə hər sessiyanın vaxtını server ölçür; bu demonun taymeri 30 dəfə sürətli işləyir.",
    "Sessions": "Sessiyalar", "This session": "Bu sessiya", "Tip: pick one task first. Execution Mode keeps the timer and the task’s next step on one screen.": "Məsləhət: əvvəlcə bir tapşırıq seç. İcra rejimi taymeri və tapşırığın növbəti addımını bir ekranda saxlayır.",
    "Describe what you need to get done. You get small steps, in order, and nothing is added until you accept it.": "Nə etməli olduğunu təsvir et. Ardıcıl kiçik addımlar alacaqsan və sən qəbul edənə qədər heç nə əlavə olunmayacaq.",
    "Hi Aysel. What’s on your plate? Try:": "Salam, Aysel. Nə işlərin var? Sına:", "IELTS essay, German words and my pitch deck": "IELTS essesi, alman sözləri və pitch deck",
    "What should I do first?": "Əvvəlcə nə edim?", "I’m behind, help": "Geri qalmışam, kömək et", "e.g. Biology test Friday and a history essay": "məs. cümə günü biologiya testi və tarix essesi", "Send": "Göndər",
    "You have nothing open. Add a task or tell me what’s coming up.": "Açıq işin yoxdur. Tapşırıq əlavə et və ya qarşıda nə olduğunu de.",
    "Drop or move the last item if the day is short. A finished small plan beats an unfinished big one.": "Gün qısadırsa, sonuncu bəndi çıxar və ya keçir. Bitmiş kiçik plan bitməmiş böyük plandan yaxşıdır.",
    "Tell me the tasks or goals in a sentence, separated by commas.": "Tapşırıqları və ya məqsədləri bir cümlədə, vergüllə ayıraraq yaz.", "Added to your tasks": "Tapşırıqlarına əlavə olundu",
    "Time-boxed goals checked against your real activity.": "Real fəaliyyətinlə yoxlanılan müddətli məqsədlər.", "Community": "İcma",
    "Five Today": "Bu gün beş", "Complete 5 tasks today.": "Bu gün 5 tapşırıq tamamla.", "Focus Three": "Üç fokus", "Finish 3 focus sessions.": "3 fokus sessiyasını bitir.",
    "Community Sprint": "İcma sprinti", "Complete 10 tasks this week with everyone who joined.": "Qoşulan hər kəslə birlikdə bu həftə 10 tapşırıq tamamla.",
    "Claimed": "Alınıb", "Claim reward": "Mükafatı al", "Joined": "Qoşulmusan", "Join": "Qoşul",
    "Spend XP you’ve earned. Your level and leaderboard XP don’t go down when you buy.": "Qazandığın XP-ni xərclə. Alış edəndə səviyyən və reytinq XP-n azalmır.",
    "Rocket avatar": "“Raket” avatarı", "Bolt avatar": "“İldırım” avatarı", "Title: Zero Delay": "Titul: Zero Delay", "Aurora frame": "“Aurora” çərçivəsi", "Emerald accent": "Zümrüd aksent", "Heatmap widget": "İstilik xəritəsi vidjeti",
    "Owned": "Səndədir", "Unlock": "Aç",
    "From your own activity. The first six days are sample data; today updates as you complete tasks.": "Öz fəaliyyətindən. İlk altı gün nümunə məlumatdır; bu gün tapşırıqları tamamladıqca yenilənir.",
    "Tasks this week": "Bu həftə tapşırıqlar", "Lifetime XP": "Ümumi XP", "Best day": "Ən yaxşı gün", "Tasks per day": "Gündəlik tapşırıqlar", "Activity calendar": "Fəaliyyət təqvimi",
    "Last 4 weeks. Weekly and monthly reports are on Silver and above.": "Son 4 həftə. Həftəlik və aylıq hesabatlar Silver və yuxarı planlardadır.",
    "Mon": "Bazar ertəsi", "Tue": "Çərşənbə axşamı", "Wed": "Çərşənbə", "Thu": "Cümə axşamı", "Fri": "Cümə", "Sat": "Şənbə", "Sun": "Bazar",
    "Aysel R.": "Aysel R.", "Levels": "Səviyyələr",
    "First Task": "İlk tapşırıq", "Complete your first task.": "İlk tapşırığını tamamla.", "10 Tasks": "10 tapşırıq", "Complete 10 tasks.": "10 tapşırıq tamamla.",
    "First Focus Session": "İlk fokus sessiyası", "Finish a focus session.": "Bir fokus sessiyasını bitir.", "Planner": "Planlayıcı", "Add a plan from the AI coach.": "AI kouçdan plan əlavə et.",
    "First Reward": "İlk mükafat", "Unlock something in the store.": "Mağazada nəyisə aç.", "Step by Step": "Addım-addım", "Finish 5 steps in Execution Mode.": "İcra rejimində 5 addımı bitir.",
    "Finish IELTS writing task 2 draft": "IELTS writing task 2 qaralamasını bitir", "German vocabulary: 30 words": "Alman sözləri: 30 söz", "Send startup pitch deck to mentor": "Startap pitch deck-ini mentora göndər", "Math homework, chapter 6": "Riyaziyyat ev tapşırığı, 6-cı fəsil",
    "Read the prompt and plan 4 paragraphs": "Tapşırığı oxu və 4 abzası planla", "Write the introduction": "Girişi yaz", "Write both body paragraphs": "Əsas hissənin hər iki abzasını yaz", "Conclusion and proofread": "Nəticə və yoxlama",
    "Your galaxy": "Sənin qalaktikan", "Every finished focus session brings XP. Spend it to bring a sleeping star system back to life.": "Hər bitmiş fokus sessiyası XP gətirir. Onu yatmış ulduz sistemini həyata qaytarmaq üçün xərclə.",
    "Demo:": "Demo:", "the sprint is shortened to 15 seconds and the XP stays in this browser. In the real app sessions start at 10 minutes and every XP is checked by the server.": "sprint 15 saniyəyə qısaldılıb və XP bu brauzerdə qalır. Real tətbiqdə sessiyalar 10 dəqiqədən başlayır və hər XP-ni server yoxlayır.",
    "Pick a task to focus on": "Fokuslanmaq üçün tapşırıq seç", "Add a task first.": "Əvvəlcə tapşırıq əlavə et.", "Demo sprint": "Demo sprint", "shortened to 15 s": "15 s-yə qısaldılıb", "Focusing on:": "Fokus:", "your task": "tapşırığın",
    "Start demo sprint": "Demo sprintə başla", "Spend your XP": "XP-ni xərclə", "Dawn Beacon": "Şəfəq Mayakı", "Beacon": "Mayak", "Dormant": "Yatır", "Revive for 40 XP": "40 XP-yə oyat",
    "The first light anyone will see when the system wakes. Small, but it guides everything else home.": "Sistem oyananda hər kəsin görəcəyi ilk işıq. Kiçikdir, amma hər şeyi evə yönəldir.",
    "World restored! ✨": "Dünya bərpa olundu! ✨", "World restored!": "Dünya bərpa olundu!", "“Good morning! I can see you from here.”": "“Sabahın xeyir! Səni buradan görürəm.”", "— Dawn Beacon": "— Şəfəq Mayakı",
    "In your account the galaxy has 14 worlds to wake up — planets, a station, satellites and more — and your focus streak lights the star.": "Hesabında qalaktikada oyadılacaq 14 dünya var — planetlər, stansiya, peyklər və s. — fokus seriyan isə ulduzu yandırır.",
    "Do another sprint": "Daha bir sprint", "The Dawn Beacon glows warm near the star.": "Şəfəq Mayakı ulduzun yanında isti işıq saçır.", "A grey, sleeping star system. The Dawn Beacon is dormant.": "Boz, yatmış ulduz sistemi. Şəfəq Mayakı yatır.",
    "Task reopened. XP is only earned once per task.": "Tapşırıq yenidən açıldı. Hər tapşırıq üçün XP yalnız bir dəfə verilir.", "Task completed.": "Tapşırıq tamamlandı.",
    "XP comes from finished focus sessions, not from ticking tasks.": "XP tapşırıqları qeyd etməkdən yox, bitmiş fokus sessiyalarından gəlir.", "Achievement unlocked:": "Nailiyyət açıldı:",
    "Step done. Keep the momentum.": "Addım hazırdır. Tempi saxla.", "Added a smaller first step.": "Daha kiçik ilk addım əlavə olundu.", "Pause or reset the timer first.": "Əvvəlcə taymeri dayandır və ya sıfırla.",
    "Challenge joined.": "Çağırışa qoşuldun.", "Demo reset.": "Demo sıfırlandı.", "Task added.": "Tapşırıq əlavə olundu.", "Demo sprint (shortened)": "Demo sprint (qısaldılmış)", "You leveled up.": "Yeni səviyyə.",
    "plans-note": "Planlar ekranı hələ ingilis dilindədir: ödəniş bölməsindəki dəyişikliklər sahibinin qərarını gözləyir.",
  };
  const D = LANG === "ru" ? RU : AZ;
  const ru = LANG === "ru";
  const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
  const low1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  /** Phrases with numbers or names. Each returns the translation or undefined. */
  const PATTERNS = [
    [/^(\d+) min$/, (m) => ru ? `${m[1]} мин` : `${m[1]} dəq`],
    [/^(\d+) min ·$/, (m) => ru ? `${m[1]} мин ·` : `${m[1]} dəq ·`],
    [/^(\d+) min focused$/, (m) => ru ? `${m[1]} мин фокуса` : `${m[1]} dəq fokus`],
    [/^(\d+) min focused on this task$/, (m) => ru ? `${m[1]} мин фокуса на этой задаче` : `Bu tapşırığa ${m[1]} dəq fokus`],
    [/^(\d+) goal$/, (m) => ru ? `Цель: ${m[1]}` : `Hədəf: ${m[1]}`],
    [/^(\d+) tasks? added with steps\.$/, (m) => ru ? `Добавлено с шагами: ${m[1]} ${plural(+m[1], "задача", "задачи", "задач")}.` : `${m[1]} tapşırıq addımlarla əlavə olundu.`],
    [/^(\d+) XP to (.+)$/, (m) => ru ? `${m[1]} XP до уровня «${tr(m[2])}»` : `“${tr(m[2])}” səviyyəsinə ${m[1]} XP`],
    [/^(\d+) lifetime XP$/, (m) => ru ? `${m[1]} XP за всё время` : `ümumi ${m[1]} XP`],
    [/^(\d+)\/(\d+) steps$/, (m) => ru ? `${m[1]}/${m[2]} шагов` : `${m[1]}/${m[2]} addım`],
    [/^(\d+) min · (high|medium|low) priority( · start with this one)?$/, (m) => ru ? `${m[1]} мин · ${tr(m[2])} приоритет${m[3] ? " · начните с этой" : ""}` : `${m[1]} dəq · ${tr(m[2])} prioritet${m[3] ? " · bundan başla" : ""}`],
    [/^(\d+) people taking part \(sample number\)$/, (m) => ru ? `Участников: ${m[1]} (пример)` : `${m[1]} iştirakçı (nümunə)`],
    [/^(\d+) requests a day on (\w+)$/, (m) => ru ? `${m[1]} запросов в день на тарифе ${m[2]}` : `${m[2]} planında gündə ${m[1]} sorğu`],
    [/^(\d+) tasks$/, (m) => ru ? `Задач: ${m[1]}` : `${m[1]} tapşırıq`],
    [/^Complete ([^·]+[^.·])$/, (m) => ru ? `Выполнить: ${tr(m[1])}` : `Tamamla: ${tr(m[1])}`],
    [/^Reopen ([^·]+[^.·])$/, (m) => ru ? `Открыть снова: ${tr(m[1])}` : `Yenidən aç: ${tr(m[1])}`],
    [/^Progress: step (\d) of 4$/, (m) => ru ? `Прогресс: шаг ${m[1]} из 4` : `Gediş: 4 addımdan ${m[1]}-i`],
    [/^Add (\d+) tasks? to my list$/, (m) => ru ? `Добавить в список (${m[1]})` : `Siyahıma ${m[1]} tapşırıq əlavə et`],
    [/^Define what “done” looks like for (.+) → Do the first 25-minute block → Review and plan the next block$/, (m) => ru ? `Описать, как выглядит „готово“: ${m[1]} → Первый блок на 25 минут → Подвести итог и спланировать следующий блок` : `${m[1]} üçün “hazırdır” nə deməkdir, yaz → İlk 25 dəqiqəlik blok → Nəticəyə bax və növbəti bloku planla`],
    [/^Estimate (\d+) min · (\d+) of (\d+) steps done$/, (m) => ru ? `Оценка ${m[1]} мин · сделано ${m[2]} из ${m[3]} шагов` : `Təxmini ${m[1]} dəq · ${m[3]} addımdan ${m[2]}-i hazırdır`],
    [/^(\d+) of (\d+) steps done$/, (m) => ru ? `Сделано ${m[1]} из ${m[2]} шагов` : `${m[2]} addımdan ${m[1]}-i hazırdır`],
    [/^Here’s a realistic order for today \((\d+) min total\):$/, (m) => ru ? `Вот реалистичный порядок на сегодня (всего ${m[1]} мин):` : `Bu gün üçün real ardıcıllıq (cəmi ${m[1]} dəq):`],
    [/^I split that into (\d+) tasks? with first steps:$/, (m) => ru ? `Я разбил это на ${m[1]} ${plural(+m[1], "задачу", "задачи", "задач")} с первыми шагами:` : `Bunu ilk addımları ilə ${m[1]} tapşırığa böldüm:`],
    [/^Level up: (\d+) · (.+)$/, (m) => ru ? `Новый уровень: ${m[1]} · ${tr(m[2])}` : `Yeni səviyyə: ${m[1]} · ${tr(m[2])}`],
    [/^Level (\d+)$/, (m) => ru ? `Уровень ${m[1]}` : `Səviyyə ${m[1]}`],
    [/^Need (\d+) XP$/, (m) => ru ? `Нужно ещё ${m[1]} XP` : `Daha ${m[1]} XP lazımdır`],
    [/^Requires level (\d+)$/, (m) => ru ? `Нужен уровень ${m[1]}` : `Səviyyə ${m[1]} lazımdır`],
    [/^🔥 (\d+)-day streak$/, (m) => ru ? `🔥 Серия: ${m[1]} ${plural(+m[1], "день", "дня", "дней")}` : `🔥 ${m[1]} günlük seriya`],
    [/^Spend 5 minutes on the first part of “(.+)”$/, (m) => ru ? `5 минут на первую часть шага «${low1(trCase(m[1]))}»` : `“${trCase(m[1])}” addımının ilk hissəsinə 5 dəqiqə ayır`],
    [/^Write down what “done” looks like \(5 min\)$/, () => ru ? "Записать, как выглядит „готово“ (5 мин)" : "“Hazırdır” nə deməkdir, yaz (5 dəq)"],
    [/^You focused for (\d+) minutes( on)?\.?$/, (m) => ru ? `Вы сфокусировались на ${m[1]} мин${m[2] ? " над задачей" : "."}` : `${m[1]} dəqiqə fokuslandın${m[2] ? ", tapşırıq:" : "."}`],
    [/^unlocked for (\d+) XP\.$/, (m) => ru ? `открыто за ${m[1]} XP.` : `${m[1]} XP-yə açıldı.`],
    [/^Achievement: (.+)$/, (m) => ru ? `Достижение: ${tr(m[1])}` : `Nailiyyət: ${tr(m[1])}`],
    [/^Challenge: (.+)$/, (m) => ru ? `Челлендж: ${tr(m[1])}` : `Çağırış: ${tr(m[1])}`],
    [/^(.+)\. You leveled up\.$/, (m) => `${tr(m[1])}. ${D["You leveled up."]}`],
    [/^(🏆|🔒) (.+)$/, (m) => `${m[1]} ${tr(m[2])}`],
    [/^(\d+) · (.+)$/, (m) => `${m[1]} · ${tr(m[2])}`],
    [/^(\d+)\. (.+?)( · \d+)?$/, (m) => `${m[1]}. ${tr(m[2])}${m[3] || ""}`],
  ];
  /** Translates one phrase; unknown text is returned unchanged (for example task titles the visitor typed). */
  function tr(s) {
    if (D[s]) return D[s];
    for (const [re, f] of PATTERNS) { const m = s.match(re); if (m) { const r = f(m); if (r) return r; } }
    if (s.includes(" · ")) { const parts = s.split(" · "); const out = parts.map(tr); if (out.some((x, i) => x !== parts[i])) return out.join(" · "); }
    return s;
  }
  /** Lookup that ignores the first letter's case ("write both body paragraphs" → the stored phrase). */
  function trCase(s) { const up = s.charAt(0).toUpperCase() + s.slice(1); const r = tr(up); return r === up ? s : r; }
  /** Translates a text node value, keeping surrounding spaces and a leading "· " separator. */
  function trNode(v) {
    const m = v.match(/^(\s*(?:· )?)([\s\S]*?)(\s*)$/);
    if (!m || !m[2] || !/[A-Za-z]/.test(m[2])) return v;
    const t = tr(m[2]);
    return t === m[2] ? v : m[1] + t + m[3];
  }
  const DAYS = ru ? ["П", "В", "С", "Ч", "П", "С", "В"] : ["B.e", "Ç.a", "Ç", "C.a", "C", "Ş", "B"];
  const ATTRS = ["placeholder", "aria-label", "title"];
  /** The Plans screen and the simulated checkout stay in English (payment wording is the owner's call). */
  function skipped(el) {
    if (!el || el.closest("[data-i18n-skip],script,style")) return true;
    if (location.hash.startsWith("#plans") && el.closest("#view")) return true;
    const modal = el.closest(".modal");
    return !!(modal && modal.querySelector("#co-t"));
  }
  function plansNote() {
    const view = document.getElementById("view");
    if (!view || !location.hash.startsWith("#plans") || view.querySelector(".i18n-note")) return;
    const p = document.createElement("p");
    p.className = "sub i18n-note"; p.lang = LANG; p.textContent = D["plans-note"];
    p.style.cssText = "margin:0 0 12px;font-size:12.5px";
    view.prepend(p);
  }
  function localize(root) {
    if (root.nodeType === 3) { if (!skipped(root.parentElement)) { const n = trNode(root.nodeValue); if (n !== root.nodeValue) root.nodeValue = n; } return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    nodes.forEach((n) => localize(n));
    // Weekday initials in the bar charts (Monday first); a single letter is too ambiguous for the dictionary.
    root.querySelectorAll(".bars").forEach((bars) => [...bars.children].forEach((d, i) => {
      const n = [...d.childNodes].find((x) => x.nodeType === 3 && /^[MTWFS]$/.test(x.nodeValue));
      if (n) n.nodeValue = DAYS[i];
    }));
    [root, ...root.querySelectorAll("*")].forEach((el) => {
      if (skipped(el)) return;
      ATTRS.forEach((a) => { const v = el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } });
    });
  }
  const start = () => {
    document.title = tr(document.title);
    localize(document.body); plansNote();
    new MutationObserver((list) => { list.forEach((r) => {
      if (r.type === "characterData") localize(r.target);
      else r.addedNodes.forEach((n) => localize(n));
    }); plansNote(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
