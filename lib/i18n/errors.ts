// Translations of server action error messages (pure module, unit tested).
// Server code keeps throwing plain English messages; act() in lib/actions/result.ts translates them for
// the user's language at the last moment. A message that isn't listed stays in English, so nothing breaks.
// Not listed on purpose: admin-panel messages (the admin panel is English only) and payment messages
// (payment code changes need the owner's approval first).

type Tr = { ru: string; az: string };

const EXACT: Record<string, Tr> = {
  "A task can have up to 30 subtasks.": { ru: "У задачи может быть не больше 30 подзадач.", az: "Tapşırığın ən çoxu 30 alt tapşırığı ola bilər." },
  "Add and finish at least one task before completing the project.": { ru: "Добавьте и выполните хотя бы одну задачу, прежде чем завершать проект.", az: "Layihəni tamamlamazdan əvvəl ən azı bir tapşırıq əlavə edib bitir." },
  "An account with this email already exists. Try signing in.": { ru: "Аккаунт с этой почтой уже существует. Попробуйте войти.", az: "Bu e-poçtla hesab artıq var. Daxil olmağa çalış." },
  "Buy this item first.": { ru: "Сначала купите этот предмет.", az: "Əvvəlcə bu əşyanı al." },
  "Cancel your paid subscription first (Subscription page), then delete your account.": { ru: "Сначала отмените платную подписку (страница «Подписка»), затем удалите аккаунт.", az: "Əvvəlcə ödənişli abunəliyi ləğv et (Abunəlik səhifəsi), sonra hesabı sil." },
  "Category challenges need a category name.": { ru: "Для челленджа по категории нужно название категории.", az: "Kateqoriya çağırışı üçün kateqoriya adı lazımdır." },
  "Category not found.": { ru: "Категория не найдена.", az: "Kateqoriya tapılmadı." },
  "Challenge not found.": { ru: "Челлендж не найден.", az: "Çağırış tapılmadı." },
  "Choose a valid timezone.": { ru: "Выберите корректный часовой пояс.", az: "Düzgün saat qurşağı seç." },
  "Competitions can last up to 3 months.": { ru: "Соревнование может длиться не больше 3 месяцев.", az: "Yarış ən çoxu 3 ay davam edə bilər." },
  "Enter a valid email address.": { ru: "Введите корректный адрес почты.", az: "Düzgün e-poçt ünvanı daxil et." },
  "Enter your name.": { ru: "Введите имя.", az: "Adını daxil et." },
  "Enter your password.": { ru: "Введите пароль.", az: "Şifrəni daxil et." },
  "Finish the challenge first.": { ru: "Сначала выполните челлендж.", az: "Əvvəlcə çağırışı tamamla." },
  "Give the task a title.": { ru: "Дайте задаче название.", az: "Tapşırığa ad ver." },
  "Invitation not found.": { ru: "Приглашение не найдено.", az: "Dəvət tapılmadı." },
  "Invite at least one friend.": { ru: "Пригласите хотя бы одного друга.", az: "Ən azı bir dostu dəvət et." },
  "Item not found.": { ru: "Предмет не найден.", az: "Əşya tapılmadı." },
  "Keep messages under 2,000 characters.": { ru: "Сообщение должно быть короче 2000 символов.", az: "Mesaj 2000 simvoldan qısa olmalıdır." },
  "Keep the title under 160 characters.": { ru: "Название должно быть короче 160 символов.", az: "Ad 160 simvoldan qısa olmalıdır." },
  "Keep your bio under 200 characters.": { ru: "Текст «О себе» должен быть короче 200 символов.", az: "“Haqqında” mətni 200 simvoldan qısa olmalıdır." },
  "Name the category.": { ru: "Назовите категорию.", az: "Kateqoriyaya ad ver." },
  "Name the competition.": { ru: "Назовите соревнование.", az: "Yarışa ad ver." },
  "Name your project.": { ru: "Назовите проект.", az: "Layihənə ad ver." },
  "Pick up to 3 priorities.": { ru: "Выберите не больше 3 приоритетов.", az: "Ən çoxu 3 prioritet seç." },
  "Project not found.": { ru: "Проект не найден.", az: "Layihə tapılmadı." },
  "Request already sent.": { ru: "Заявка уже отправлена.", az: "Sorğu artıq göndərilib." },
  "Request not found.": { ru: "Заявка не найдена.", az: "Sorğu tapılmadı." },
  "Select at least one task.": { ru: "Выберите хотя бы одну задачу.", az: "Ən azı bir tapşırıq seç." },
  "Sessions are at least 1 minute.": { ru: "Сессия длится минимум 1 минуту.", az: "Sessiya ən azı 1 dəqiqədir." },
  "Sessions are at most 4 hours.": { ru: "Сессия длится максимум 4 часа.", az: "Sessiya ən çoxu 4 saatdır." },
  "Something went wrong on our side. Please try again.": { ru: "У нас что-то пошло не так. Попробуйте ещё раз.", az: "Bizim tərəfdə xəta baş verdi. Yenidən cəhd et." },
  "Please check the form and try again.": { ru: "Проверьте форму и попробуйте снова.", az: "Formanı yoxla və yenidən cəhd et." },
  "Task not found.": { ru: "Задача не найдена.", az: "Tapşırıq tapılmadı." },
  "Tell us briefly what’s wrong.": { ru: "Коротко опишите, в чём проблема.", az: "Problemi qısaca yaz." },
  "That already exists.": { ru: "Такое уже существует.", az: "Bu artıq mövcuddur." },
  "That email and password don’t match.": { ru: "Почта и пароль не совпадают.", az: "E-poçt və şifrə uyğun gəlmir." },
  "That password is too long.": { ru: "Пароль слишком длинный.", az: "Şifrə çox uzundur." },
  "That username is taken. Try another one.": { ru: "Это имя пользователя занято. Попробуйте другое.", az: "Bu istifadəçi adı tutulub. Başqasını sına." },
  "That username is taken.": { ru: "Это имя пользователя занято.", az: "Bu istifadəçi adı tutulub." },
  "That’s a lot of clicks at once. Wait a moment and try again.": { ru: "Слишком много нажатий подряд. Подождите немного и попробуйте снова.", az: "Bir anda çox klik. Bir az gözlə və yenidən cəhd et." },
  "The AI coach couldn’t respond. Please try again. This request didn’t count toward your limit.": { ru: "AI-коуч не смог ответить. Попробуйте ещё раз. Этот запрос не засчитан в лимит.", az: "AI kouç cavab verə bilmədi. Yenidən cəhd et. Bu sorğu limitə sayılmadı." },
  "The AI coach isn’t configured correctly. Please contact support.": { ru: "AI-коуч настроен неправильно. Обратитесь в поддержку.", az: "AI kouç düzgün qurulmayıb. Dəstəyə müraciət et." },
  "The AI couldn’t respond right now. This request didn’t count toward your limit.": { ru: "AI сейчас не смог ответить. Этот запрос не засчитан в лимит.", az: "AI hazırda cavab verə bilmədi. Bu sorğu limitə sayılmadı." },
  "The AI service is busy right now. Please try again in a minute. This request didn’t count toward your limit.": { ru: "AI-сервис сейчас перегружен. Попробуйте через минуту. Этот запрос не засчитан в лимит.", az: "AI xidməti hazırda məşğuldur. Bir dəqiqədən sonra yenidən cəhd et. Bu sorğu limitə sayılmadı." },
  "The Free plan includes 5 categories. Silver adds unlimited categories.": { ru: "В тарифе Free доступно 5 категорий. В Silver — без ограничений.", az: "Free planına 5 kateqoriya daxildir. Silver limitsiz kateqoriya verir." },
  "The end date must be after the start date.": { ru: "Дата окончания должна быть позже даты начала.", az: "Bitmə tarixi başlama tarixindən sonra olmalıdır." },
  "This account has been disabled. Contact support if you think this is a mistake.": { ru: "Этот аккаунт отключён. Если это ошибка, обратитесь в поддержку.", az: "Bu hesab deaktiv edilib. Səhv olduğunu düşünürsənsə, dəstəyə yaz." },
  "This challenge has ended.": { ru: "Этот челлендж завершился.", az: "Bu çağırış bitib." },
  "This challenge isn’t available.": { ru: "Этот челлендж недоступен.", az: "Bu çağırış əlçatan deyil." },
  "This item comes with a subscription plan and can’t be bought with XP.": { ru: "Этот предмет входит в тариф подписки, за XP его не купить.", az: "Bu əşya abunəlik planı ilə gəlir, XP ilə alınmır." },
  "This item isn’t available.": { ru: "Этот предмет недоступен.", az: "Bu əşya əlçatan deyil." },
  "This one is already fully upgraded.": { ru: "Здесь уже всё улучшено до максимума.", az: "Bu artıq tam təkmilləşdirilib." },
  "This reset link is invalid or has expired. Request a new one.": { ru: "Ссылка для сброса недействительна или устарела. Запросите новую.", az: "Bərpa linki etibarsızdır və ya vaxtı bitib. Yenisini istə." },
  "This session has already ended.": { ru: "Эта сессия уже завершена.", az: "Bu sessiya artıq bitib." },
  "This user can’t be found.": { ru: "Пользователь не найден.", az: "İstifadəçi tapılmadı." },
  "Too many attempts. Please wait a few minutes.": { ru: "Слишком много попыток. Подождите несколько минут.", az: "Çox cəhd. Bir neçə dəqiqə gözlə." },
  "Too many requests. Please try again later.": { ru: "Слишком много запросов. Попробуйте позже.", az: "Çox sorğu. Sonra yenidən cəhd et." },
  "Too many sign-in attempts. Please wait 15 minutes and try again.": { ru: "Слишком много попыток входа. Подождите 15 минут и попробуйте снова.", az: "Çox giriş cəhdi. 15 dəqiqə gözlə və yenidən cəhd et." },
  "Too many sign-ups from this network. Please try again later.": { ru: "Слишком много регистраций из этой сети. Попробуйте позже.", az: "Bu şəbəkədən çox qeydiyyat. Sonra yenidən cəhd et." },
  "Type at least 2 characters.": { ru: "Введите хотя бы 2 символа.", az: "Ən azı 2 simvol yaz." },
  "Type your username exactly to confirm.": { ru: "Для подтверждения введите имя пользователя точно.", az: "Təsdiq üçün istifadəçi adını dəqiq yaz." },
  "Unknown action.": { ru: "Неизвестное действие.", az: "Naməlum əməliyyat." },
  "Unknown item.": { ru: "Неизвестный предмет.", az: "Naməlum əşya." },
  "Unknown object.": { ru: "Неизвестный объект.", az: "Naməlum obyekt." },
  "Use a valid date.": { ru: "Укажите корректную дату.", az: "Düzgün tarix göstər." },
  "Use at least 8 characters for your password.": { ru: "Пароль должен быть не короче 8 символов.", az: "Şifrə ən azı 8 simvol olmalıdır." },
  "Usernames use 3–24 letters, numbers or underscores.": { ru: "Имя пользователя: 3–24 буквы, цифры или подчёркивания.", az: "İstifadəçi adı: 3–24 hərf, rəqəm və ya alt xətt." },
  "Weekday and monthly repeats are part of Gold. Daily and weekly repeats are free.": { ru: "Повтор по будням и ежемесячно входит в Gold. Ежедневный и еженедельный — бесплатно.", az: "İş günləri və aylıq təkrar Gold planına daxildir. Gündəlik və həftəlik təkrar pulsuzdur." },
  "We’ve sent a few already. Please check your inbox or try again in an hour.": { ru: "Мы уже отправили несколько писем. Проверьте почту или попробуйте через час.", az: "Artıq bir neçə məktub göndərmişik. Poçtunu yoxla və ya bir saatdan sonra cəhd et." },
  "Widgets are turned on from the dashboard’s Customize menu.": { ru: "Виджеты включаются в меню «Настроить» на главной.", az: "Vidjetlər ana səhifənin Fərdiləşdir menyusundan açılır." },
  "Write a message first.": { ru: "Сначала напишите сообщение.", az: "Əvvəlcə mesaj yaz." },
  "Write the step first.": { ru: "Сначала напишите шаг.", az: "Əvvəlcə addımı yaz." },
  "You already have a Focus Bet this week. A new one opens on Monday.": { ru: "Ставка на фокус на этой неделе уже есть. Новая — с понедельника.", az: "Bu həftə artıq fokus mərcin var. Yenisi bazar ertəsi açılır." },
  "You already have a category with that name.": { ru: "Категория с таким названием уже есть.", az: "Bu adda kateqoriyan artıq var." },
  "You already own this item.": { ru: "Этот предмет у вас уже есть.", az: "Bu əşya artıq səndədir." },
  "You can only invite friends.": { ru: "Приглашать можно только друзей.", az: "Yalnız dostları dəvət edə bilərsən." },
  "You can’t add yourself.": { ru: "Нельзя добавить себя.", az: "Özünü əlavə edə bilməzsən." },
  "You don’t have enough XP for this yet.": { ru: "Для этого пока не хватает XP.", az: "Bunun üçün hələ kifayət qədər XP yoxdur." },
  "You don’t have permission to do that.": { ru: "У вас нет прав на это действие.", az: "Bunu etməyə icazən yoxdur." },
  "Your current password isn’t correct.": { ru: "Текущий пароль неверный.", az: "Hazırkı şifrə düzgün deyil." },
  "Your email is already verified.": { ru: "Ваша почта уже подтверждена.", az: "E-poçtun artıq təsdiqlənib." },
  "Your session has expired. Please sign in again.": { ru: "Сессия истекла. Войдите снова.", az: "Sessiyanın vaxtı bitib. Yenidən daxil ol." },
  "You’re already friends.": { ru: "Вы уже друзья.", az: "Siz artıq dostsunuz." },
  "You’re already in this challenge.": { ru: "Вы уже участвуете в этом челлендже.", az: "Bu çağırışda artıq iştirak edirsən." },
  "You’re asking very quickly. Wait a moment and try again.": { ru: "Вы спрашиваете слишком быстро. Подождите немного и попробуйте снова.", az: "Çox tez soruşursan. Bir az gözlə və yenidən cəhd et." },
  "You’re not in this challenge.": { ru: "Вы не участвуете в этом челлендже.", az: "Bu çağırışda iştirak etmirsən." },
  "You’re sending messages very quickly. Wait a moment and try again.": { ru: "Вы отправляете сообщения слишком быстро. Подождите немного и попробуйте снова.", az: "Mesajları çox tez göndərirsən. Bir az gözlə və yenidən cəhd et." },
  "You’ve already added tasks from this plan.": { ru: "Задачи из этого плана уже добавлены.", az: "Bu plandan tapşırıqları artıq əlavə etmisən." },
  "You’ve already claimed this reward.": { ru: "Эта награда уже получена.", az: "Bu mükafatı artıq almısan." },
  "You’ve reached the limit of 2,000 open tasks. Complete or delete some first.": { ru: "Достигнут лимит в 2000 открытых задач. Сначала выполните или удалите часть.", az: "2000 açıq tapşırıq limitinə çatmısan. Əvvəlcə bəzilərini tamamla və ya sil." },
  "You’ve sent a lot of requests. Try again later.": { ru: "Вы отправили много запросов. Попробуйте позже.", az: "Çox sorğu göndərmisən. Sonra yenidən cəhd et." },
  "You’ve sent several reports today. Our team will review them.": { ru: "Сегодня вы уже отправили несколько жалоб. Команда их рассмотрит.", az: "Bu gün artıq bir neçə şikayət göndərmisən. Komandamız onlara baxacaq." },
  "Give the deck a name.": { ru: "Дайте колоде название.", az: "Dəstəyə ad ver." },
  "Keep the deck name under 80 characters.": { ru: "Название колоды должно быть короче 80 символов.", az: "Dəstənin adı 80 simvoldan qısa olmalıdır." },
  "Write the question side.": { ru: "Заполните сторону с вопросом.", az: "Sual tərəfini yaz." },
  "Write the answer side.": { ru: "Заполните сторону с ответом.", az: "Cavab tərəfini yaz." },
  "Keep the question under 500 characters.": { ru: "Вопрос должен быть короче 500 символов.", az: "Sual 500 simvoldan qısa olmalıdır." },
  "Keep the answer under 1,000 characters.": { ru: "Ответ должен быть короче 1000 символов.", az: "Cavab 1000 simvoldan qısa olmalıdır." },
  "Deck not found.": { ru: "Колода не найдена.", az: "Dəstə tapılmadı." },
  "Card not found.": { ru: "Карточка не найдена.", az: "Kart tapılmadı." },
  "You can have up to 100 decks.": { ru: "Можно создать не больше 100 колод.", az: "Ən çoxu 100 dəstə yarada bilərsən." },
  "A deck can hold up to 1,000 cards. Start a new deck for the rest.": { ru: "В колоде может быть не больше 1000 карточек. Для остальных создайте новую колоду.", az: "Dəstədə ən çoxu 1000 kart ola bilər. Qalanları üçün yeni dəstə yarat." },
  "No cards found. Put one card per line: question - answer.": { ru: "Карточки не найдены. Пишите по одной на строку: вопрос - ответ.", az: "Kart tapılmadı. Hər sətirdə bir kart yaz: sual - cavab." },
};

// Messages with numbers or names. Each pattern matches the English text; $1, $2 are the captured parts.
const PATTERNS: [RegExp, Tr][] = [
  [/^Finish the (\d+) open tasks? in this project first\.$/, { ru: "Сначала выполните открытые задачи проекта: $1.", az: "Əvvəlcə layihədəki $1 açıq tapşırığı bitir." }],
  [/^Pick between (\d+) and (\d+) sessions\.$/, { ru: "Выберите от $1 до $2 сессий.", az: "$1 ilə $2 arasında sessiya seç." }],
  [/^Stake between (\d+) and (\d+) XP\.$/, { ru: "Ставка — от $1 до $2 XP.", az: "Mərc $1 ilə $2 XP arasında olmalıdır." }],
  [/^This challenge is included with the (\w+) plan\.$/, { ru: "Этот челлендж входит в тариф $1.", az: "Bu çağırış $1 planına daxildir." }],
  [/^This item is included with the (\w+) plan\.$/, { ru: "Этот предмет входит в тариф $1.", az: "Bu əşya $1 planına daxildir." }],
  [/^This item unlocks at level (\d+)\. You’re level (\d+)\.$/, { ru: "Предмет открывается на уровне $1. Ваш уровень: $2.", az: "Bu əşya üçün səviyyə $1 lazımdır. Səviyyən: $2." }],
  [/^You already hold (\d+) Streak Freezes, the most you can keep\.$/, { ru: "У вас уже $1 заморозки серии — это максимум.", az: "Səndə artıq $1 seriya dondurma var, bu maksimumdur." }],
  [/^You can have up to (\d+) active challenges\. Healthy consistency beats doing everything at once\.$/, { ru: "Одновременно можно участвовать максимум в $1 челленджах. Спокойное постоянство лучше, чем всё сразу.", az: "Eyni anda ən çoxu $1 aktiv çağırışın ola bilər. Sağlam ardıcıllıq hər şeyi birdən etməkdən yaxşıdır." }],
  [/^You need (\d+) more XP for this\.$/, { ru: "Для этого нужно ещё $1 XP.", az: "Bunun üçün daha $1 XP lazımdır." }],
  [/^You need (\d+) more XP for that stake\.$/, { ru: "Для такой ставки нужно ещё $1 XP.", az: "Bu mərc üçün daha $1 XP lazımdır." }],
  [/^You need (\d+) more XP for this\. Every finished focus session brings XP\.$/, { ru: "Для этого нужно ещё $1 XP. Каждая завершённая сессия фокуса приносит XP.", az: "Bunun üçün daha $1 XP lazımdır. Hər tamamlanmış fokus sessiyası XP gətirir." }],
  [/^You need (\d+) more XP for a Streak Freeze\.$/, { ru: "Для заморозки серии нужно ещё $1 XP.", az: "Seriya dondurma üçün daha $1 XP lazımdır." }],
  [/^Your (\w+) plan includes (\d+) active projects\. Archive one, or upgrade for more\.$/, { ru: "В тарифе $1 доступно активных проектов: $2. Отправьте один в архив или повысьте тариф.", az: "$1 planına $2 aktiv layihə daxildir. Birini arxivə köçür və ya planı yüksəlt." }],
  [/^Your plan includes (\d+) active projects\. Archive another one first\.$/, { ru: "В вашем тарифе доступно активных проектов: $1. Сначала отправьте другой в архив.", az: "Planına $1 aktiv layihə daxildir. Əvvəlcə başqasını arxivə köçür." }],
  [/^You’ve used all (\d+) AI requests for today on the (\w+) plan\. They reset tomorrow, or upgrade for more\.$/, { ru: "Вы использовали все AI-запросы на сегодня ($1, тариф $2). Они обновятся завтра, или повысьте тариф.", az: "$2 planında bu günkü $1 AI sorğusunun hamısını istifadə etmisən. Sabah yenilənir, və ya planı yüksəlt." }],
  [/^You’ve used all (\d+) AI requests for today\. Your next unfinished step is still shown on the page\.$/, { ru: "Вы использовали все AI-запросы на сегодня ($1). Следующий незавершённый шаг по-прежнему показан на странице.", az: "Bu günkü $1 AI sorğusunun hamısını istifadə etmisən. Növbəti bitməmiş addım səhifədə göstərilir." }],
  [/^(.+) is part of a higher plan\. On Free you can break down tasks, plan your day and get end-of-day reports\.$/, { ru: "«$1» входит в более высокий тариф. На Free можно разбивать задачи, планировать день и получать отчёт за день.", az: "“$1” daha yüksək plana daxildir. Free planında tapşırıqları bölə, günü planlaya və gün sonu hesabatı ala bilərsən." }],
];

// Names that appear inside templated messages (the AI coach quick actions in lib/actions/coach.ts).
const NAMES: Record<string, Tr> = {
  "Daily plan": { ru: "План на день", az: "Gündəlik plan" },
  "Weekly AI review": { ru: "Недельный AI-обзор", az: "Həftəlik AI icmalı" },
  "AI task prioritization": { ru: "AI-приоритизация задач", az: "Tapşırıqların AI ilə prioritetləşdirilməsi" },
  "Weekly and monthly AI plans": { ru: "AI-планы на неделю и месяц", az: "Həftəlik və aylıq AI planları" },
  "Adaptive accountability coaching": { ru: "Адаптивный коучинг", az: "Adaptiv kouçluq" },
  "End-of-day report": { ru: "Отчёт за день", az: "Gün sonu hesabatı" },
};

/** The message in the user's language, or the English original when there's no translation. */
export function translateError(message: string, locale: string): string {
  if (locale !== "ru" && locale !== "az") return message;
  const exact = EXACT[message];
  if (exact) return exact[locale];
  for (const [re, tr] of PATTERNS) {
    const m = message.match(re);
    if (m) return tr[locale].replace(/\$(\d)/g, (_, i) => {
        const part = m[Number(i)] ?? "";
        return NAMES[part]?.[locale] ?? part;
      });
  }
  return message;
}
