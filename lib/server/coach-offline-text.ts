// Text of the offline coach (lib/server/coach-offline.ts) in English, Russian and Azerbaijani.
// Pure module. Every number and task name comes from the caller; these functions only word it.
// ru/az are drafts and still need a native speaker's review.

export type Lang = "en" | "ru" | "az";

type Forms = { en: [string, string]; ru: [string, string, string]; az: string };
const NOUN = {
  day: { en: ["day", "days"], ru: ["день", "дня", "дней"], az: "gün" },
  task: { en: ["task", "tasks"], ru: ["задача", "задачи", "задач"], az: "tapşırıq" },
  session: { en: ["session", "sessions"], ru: ["сессия", "сессии", "сессий"], az: "sessiya" },
  freeze: { en: ["Streak Freeze", "Streak Freezes"], ru: ["заморозка серии", "заморозки серии", "заморозок серии"], az: "seriya dondurması" },
  overdue: { en: ["overdue task", "overdue tasks"], ru: ["просроченная задача", "просроченные задачи", "просроченных задач"], az: "gecikmiş tapşırıq" },
} satisfies Record<string, Forms>;
type Noun = keyof typeof NOUN;

function ruForm(n: number): 0 | 1 | 2 {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return 2;
  if (b === 1) return 0;
  if (b >= 2 && b <= 4) return 1;
  return 2;
}

export function words(lang: Lang) {
  const n = (count: number, noun: Noun) => {
    const f = NOUN[noun];
    if (lang === "ru") return `${count} ${f.ru[ruForm(count)]}`;
    if (lang === "az") return `${count} ${f.az}`;
    return `${count} ${count === 1 ? f.en[0] : f.en[1]}`;
  };
  const and = lang === "ru" ? "и" : lang === "az" ? "və" : "and";
  const list = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`;
  const q = (s: string) => lang === "ru" ? `«${s}»` : `“${s}”`;
  const pick = <T>(en: T, ru: T, az: T): T => (lang === "ru" ? ru : lang === "az" ? az : en);
  const WD = {
    en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    ru: ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"],
    az: ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"],
  };
  const weekday = (day: string) => WD[lang][new Date(`${day}T12:00:00Z`).getUTCDay()];
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  return {
    n, list, q, weekday, cap,
    // Why a task is urgent. In English it follows "because it’s" / "is", in ru/az it stands on its own.
    why: {
      overdue: (d: number) => pick(`overdue by ${n(d, "day")}`, `просрочена на ${n(d, "day")}`, `${n(d, "day")} gecikib`),
      dueTodayHigh: pick("due today and high priority", "срок сегодня, высокий приоритет", "bu gün bitməlidir, yüksək prioritet"),
      dueToday: pick("due today", "срок сегодня", "bu gün bitməlidir"),
      dueTomorrow: pick("due tomorrow", "срок завтра", "sabah bitməlidir"),
      dueIn: (d: number, est: number | null) => pick(
        `due in ${d} days${est ? `, and it needs about ${est} min, so start early` : ""}`,
        `срок через ${n(d, "day")}${est ? `, нужно около ${est} мин, лучше начать заранее` : ""}`,
        `${d} günə bitməlidir${est ? `, təxminən ${est} dəq lazımdır, tez başla` : ""}`),
      high: pick("high priority", "высокий приоритет", "yüksək prioritet"),
      quick: (m: number) => pick(`a quick win, about ${m} min`, `быстрая победа, около ${m} мин`, `tez qələbə, təxminən ${m} dəq`),
      openFor: (d: number) => pick(`open for ${d} days`, `открыта ${n(d, "day")}`, `${d} gündür açıqdır`),
      none: pick("no deadline yet", "срока пока нет", "hələ son tarix yoxdur"),
    },
    startStep: (title: string, step: string) => pick(`Open ${q(title)} in Execution Mode and do ${q(step)}.`, `Откройте ${q(title)} в режиме выполнения и сделайте ${q(step)}.`, `${q(title)} tapşırığını İcra rejimində aç və ${q(step)} addımını et.`),
    startSession: (title: string) => pick(`Open ${q(title)} in Execution Mode and work on it for one 25-minute session.`, `Откройте ${q(title)} в режиме выполнения и поработайте одну 25-минутную сессию.`, `${q(title)} tapşırığını İcra rejimində aç və bir 25 dəqiqəlik sessiya işlə.`),
    bestHour: (time: string) => pick(`You usually focus best around ${time}. If you can, save the hardest block for then.`, `Лучше всего вы обычно концентрируетесь около ${time}. Если можете, оставьте самый трудный блок на это время.`, `Adətən ${time} radələrində ən yaxşı fokuslanırsan. Bacarırsansa, ən çətin bloku o vaxta saxla.`),
    nextAction: (s: string) => pick(`Next action: ${s}`, `Следующее действие: ${s}`, `Növbəti addım: ${s}`),
    firstStep: (s: string) => pick(` First step: ${s}.`, ` Первый шаг: ${s}.`, ` İlk addım: ${s}.`),
    nextStepInline: (s: string) => pick(` Next step: ${s}.`, ` Следующий шаг: ${s}.`, ` Növbəti addım: ${s}.`),
    day: {
      noOpen: pick("You have no open tasks. Add the one thing you need to get done today, and I’ll turn it into steps.", "Открытых задач нет. Добавьте одно главное дело на сегодня, и я разобью его на шаги.", "Açıq tapşırığın yoxdur. Bu gün etməli olduğun bir işi əlavə et, mən onu addımlara bölərəm."),
      over: (end: string, title: string, why: string) => pick(`Your working day is over (it ends at ${end}). Rest now. Tomorrow, start with ${q(title)} (${why}).`, `Рабочий день окончен (он заканчивается в ${end}). Отдохните. Завтра начните с ${q(title)} (${why}).`, `İş günün bitib (${end}-da bitir). İndi dincəl. Sabah ${q(title)} ilə başla (${why}).`),
      brk: pick("Break", "Перерыв", "Fasilə"),
      tooLittle: (mins: number, title: string, why: string) => pick(`You have about ${mins} minutes left today, less than your next task needs. Do one 25-minute session on ${q(title)} (${why}) and move the rest to tomorrow.`, `Сегодня осталось около ${mins} минут — меньше, чем нужно следующей задаче. Сделайте одну 25-минутную сессию по ${q(title)} (${why}), остальное перенесите на завтра.`, `Bu gün təxminən ${mins} dəqiqə qalıb, növbəti tapşırığa lazım olandan azdır. ${q(title)} üzərində bir 25 dəqiqəlik sessiya et (${why}), qalanını sabaha keçir.`),
      overBudget: (planned: number, left: number) => pick(`Today’s due and overdue work needs about ${planned} minutes, but you have about ${left} left. Here’s what fits, most urgent first:`, `На сегодняшние и просроченные задачи нужно около ${planned} минут, а осталось около ${left}. Вот что помещается, самое срочное сверху:`, `Bu günkü və gecikmiş işlərə təxminən ${planned} dəqiqə lazımdır, amma təxminən ${left} dəqiqən qalıb. Sığanlar, ən təcili əvvəldə:`),
      early: (start: string) => pick(`Your day starts at ${start}. Here’s a plan, most urgent first:`, `Ваш день начинается в ${start}. Вот план, самое срочное сверху:`, `Günün ${start}-da başlayır. Plan budur, ən təcili əvvəldə:`),
      rest: (end: string) => pick(`Here’s a plan for the time left today (until ${end}), most urgent first:`, `План на оставшееся время сегодня (до ${end}), самое срочное сверху:`, `Bu gün qalan vaxt üçün plan (${end}-dək), ən təcili əvvəldə:`),
      later: (light: boolean, items: string, more: number) => pick(
        `${light ? "Later, if you have energy" : "Move to tomorrow"}: ${items}${more > 0 ? ` and ${more} more` : ""}.`,
        `${light ? "Позже, если будут силы" : "Перенести на завтра"}: ${items}${more > 0 ? ` и ещё ${more}` : ""}.`,
        `${light ? "Sonra, enerjin olsa" : "Sabaha keçir"}: ${items}${more > 0 ? ` və daha ${more}` : ""}.`),
      heavy: (avg: number) => pick(`That’s more focus than your recent average of about ${avg} minutes a day. If it feels like too much, stop after the first two blocks: that still counts.`, `Это больше, чем ваш недавний средний фокус — около ${avg} минут в день. Если тяжело, остановитесь после первых двух блоков: это тоже засчитывается.`, `Bu, son günlərdəki orta fokusundan (gündə təxminən ${avg} dəqiqə) çoxdur. Ağır gəlsə, ilk iki blokdan sonra dayan: bu da sayılır.`),
    },
    prio: {
      none: pick("You have no open tasks to prioritise. Add what’s on your mind and I’ll sort it.", "Нет открытых задач, которые нужно упорядочить. Добавьте то, что у вас в голове, и я разложу по порядку.", "Prioritetləşdiriləcək açıq tapşırıq yoxdur. Ağlındakıları əlavə et, mən sıralayım."),
      ord: pick(["First", "Second", "Third"], ["Первое", "Второе", "Третье"], ["Birinci", "İkinci", "Üçüncü"]),
      line: (i: number, word: string, title: string, why: string) => pick(`${i}. ${word}: ${title}, because it’s ${why}.`, `${i}. ${word}: ${title} — ${why}.`, `${i}. ${word}: ${title} — ${why}.`),
      rest: (count: number) => pick(`The other ${n(count, "task")} can wait until these are done.`, `Остальные задачи (${count}) подождут, пока вы не закончите эти.`, `Qalan ${n(count, "task")} bunlar bitənə qədər gözləyə bilər.`),
      stuck: (title: string) => pick(`${q(title)} has been sitting for a while. Shrink it to one 10-minute step, or drop it if it no longer matters.`, `Задача ${q(title)} давно лежит без движения. Сократите её до одного 10-минутного шага или уберите, если она больше не важна.`, `${q(title)} çoxdandır yerindən tərpənmir. Onu bir 10 dəqiqəlik addıma kiçilt və ya artıq vacib deyilsə, sil.`),
    },
    behind: {
      none: pick("Nothing is open, so you’re not behind. Take a breather, or add tomorrow’s first task now.", "Открытых задач нет, так что вы не отстаёте. Передохните или добавьте первую задачу на завтра.", "Açıq tapşırıq yoxdur, deməli geri qalmırsan. Nəfəs al və ya sabahın ilk tapşırığını indi əlavə et."),
      keep: (title: string, why: string) => pick(`No guilt, let’s recalculate. Keep one thing: ${q(title)} (${why}).`, `Без чувства вины — просто пересчитаем. Оставьте одно дело: ${q(title)} (${why}).`, `Günahkarlıq hissi lazım deyil, yenidən hesablayaq. Bir işi saxla: ${q(title)} (${why}).`),
      shrink: (m: number) => pick(`It needs about ${m} minutes. Shrink today’s goal to one 25-minute session on it; that’s enough to stay on track.`, `Это займёт около ${m} минут. Сократите цель на сегодня до одной 25-минутной сессии — этого достаточно, чтобы не сбиться.`, `Ona təxminən ${m} dəqiqə lazımdır. Bu günün hədəfini bir 25 dəqiqəlik sessiyaya endir, bu kifayətdir.`),
      fits: (m: number) => pick(`It needs about ${m} minutes, so it still fits today.`, `Это займёт около ${m} минут, так что сегодня ещё помещается.`, `Ona təxminən ${m} dəqiqə lazımdır, bu gün hələ sığır.`),
      move: (items: string) => pick(`Move to tomorrow: ${items}. Change their due dates in Tasks so today’s list is honest.`, `Перенесите на завтра: ${items}. Поменяйте их сроки в «Задачах», чтобы список на сегодня был честным.`, `Sabaha keçir: ${items}. Son tarixlərini Tapşırıqlar bölməsində dəyiş ki, bu günün siyahısı real olsun.`),
      freezes: (k: number) => pick(`Your streak is protected by ${n(k, "freeze")} if today slips completely.`, `Если сегодня совсем не получится, серию защитят заморозки (у вас: ${k}).`, `Bu gün tam alınmasa, seriyanı ${n(k, "freeze")} qoruyacaq.`),
    },
    report: {
      done: (k: number, items: string, more: boolean) => pick(`Today you finished ${n(k, "task")}: ${items}${more ? " and more" : ""}.`, `Сегодня выполнено задач: ${k} — ${items}${more ? " и другие" : ""}.`, `Bu gün ${n(k, "task")} bitirdin: ${items}${more ? " və s." : ""}.`),
      none: pick("You didn’t finish a task today.", "Сегодня задачи не выполнены.", "Bu gün tapşırıq bitirmədin."),
      stats: (focus: number, pending: number, overdue: number, week: number) => pick(
        `Focus: ${focus} minutes. Still open: ${pending}${overdue ? ` (${overdue} overdue)` : ""}. This week: ${n(week, "task")} done.`,
        `Фокус: ${focus} минут. Ещё открыто: ${pending}${overdue ? ` (просрочено: ${overdue})` : ""}. За неделю выполнено задач: ${week}.`,
        `Fokus: ${focus} dəqiqə. Hələ açıq: ${pending}${overdue ? ` (${overdue} gecikmiş)` : ""}. Bu həftə: ${n(week, "task")} bitib.`),
      bet: (done: number, target: number) => pick(`Focus Bet: ${done} of ${target} sessions. ${target - done} to go.`, `Ставка на фокус: ${done} из ${target} сессий. Осталось ${target - done}.`, `Fokus mərci: ${target} sessiyadan ${done}. ${target - done} qalıb.`),
      tomorrow: (title: string, why: string, step: string | null) => pick(
        `Tomorrow, start with ${q(title)} (${why})${step ? `: ${step}` : ""}. Decide it now so you can begin without thinking.`,
        `Завтра начните с ${q(title)} (${why})${step ? `: ${step}` : ""}. Решите это сейчас, чтобы утром начать не раздумывая.`,
        `Sabah ${q(title)} ilə başla (${why})${step ? `: ${step}` : ""}. İndi qərar ver ki, səhər düşünmədən başlayasan.`),
      tomorrowNone: pick("Tomorrow, start by adding the one thing that matters most.", "Завтра начните с того, что добавите самое важное дело.", "Sabah ən vacib işi əlavə etməklə başla."),
    },
    weekly: {
      tipActive: pick("Be active on more days, even with one 10-minute session. Consistency beats long sessions.", "Будьте активны в большее число дней, пусть даже одной 10-минутной сессией. Постоянство важнее длинных сессий.", "Daha çox gün aktiv ol, bir 10 dəqiqəlik sessiya ilə olsa belə. Ardıcıllıq uzun sessiyalardan vacibdir."),
      tipOverdue: (k: number) => pick(`Clear or reschedule the ${n(k, "overdue")} first; they drain focus.`, `Сначала закройте или перенесите просроченные задачи (${k}): они отнимают фокус.`, `Əvvəlcə gecikmiş tapşırıqları (${k}) bağla və ya vaxtını dəyiş: onlar fokusu yeyir.`),
      tipStuck: (title: string) => pick(`Split or drop ${q(title)}: it has been open for a long time.`, `Разбейте или уберите задачу ${q(title)}: она открыта очень давно.`, `${q(title)} tapşırığını böl və ya sil: çoxdandır açıqdır.`),
      tipShort: pick("Your sessions average under 20 minutes. Try one 25-minute session a day for deeper work.", "Ваши сессии в среднем короче 20 минут. Попробуйте одну 25-минутную сессию в день для более глубокой работы.", "Sessiyaların orta hesabla 20 dəqiqədən qısadır. Daha dərin iş üçün gündə bir 25 dəqiqəlik sessiya sına."),
      tipBest: (time: string) => pick(`Protect ${time} for your hardest task: that’s when you focus best.`, `Оставьте ${time} для самой трудной задачи: в это время вы лучше всего концентрируетесь.`, `${time} saatını ən çətin tapşırıq üçün qoru: o vaxt ən yaxşı fokuslanırsan.`),
      tipKeep: pick("Keep the rhythm, and plan Monday’s first task before the weekend ends.", "Держите ритм и запланируйте первую задачу понедельника до конца выходных.", "Ritmi saxla və həftəsonu bitməmiş bazar ertəsinin ilk tapşırığını planla."),
      summary: (done: number, focus: number, sessions: number, active: number) => pick(
        `Your last 7 days: ${n(done, "task")} completed and ${focus} minutes of focus across ${n(sessions, "session")}, active on ${active} of 7 days.`,
        `Последние 7 дней: выполнено задач — ${done}, фокус — ${focus} минут за ${n(sessions, "session")}, активных дней — ${active} из 7.`,
        `Son 7 gün: ${n(done, "task")} tamamlandı, ${n(sessions, "session")} ərzində ${focus} dəqiqə fokus, 7 gündən ${active} gün aktiv.`),
      best: (day: string, done: number, focus: number) => pick(`Strongest day: ${day} (${n(done, "task")}, ${focus} min focus).`, `Самый сильный день: ${day} (задач: ${done}, фокус ${focus} мин).`, `Ən güclü gün: ${day} (${n(done, "task")}, ${focus} dəq fokus).`),
      quiet: (items: string) => pick(`Quiet days: ${items}.`, `Тихие дни: ${items}.`, `Sakit günlər: ${items}.`),
      next: pick("For next week:", "На следующую неделю:", "Növbəti həftə üçün:"),
    },
    week: {
      none: pick("You have no open tasks. Tell me your goals for the week and I’ll break them into tasks.", "Открытых задач нет. Расскажите о целях на неделю, и я разобью их на задачи.", "Açıq tapşırığın yoxdur. Həftəlik hədəflərini yaz, mən onları tapşırıqlara bölüm."),
      today: pick("Today", "Сегодня", "Bu gün"),
      min: (m: number) => pick(`${m} min`, `${m} мин`, `${m} dəq`),
      intro: (cap: number) => pick(`Here’s your week, keeping each day to about ${cap} minutes (based on your recent focus):`, `Ваша неделя, примерно по ${cap} минут в день (по вашему недавнему фокусу):`, `Həftən budur, hər gün təxminən ${cap} dəqiqə (son fokusuna görə):`),
      footer: pick("Deadlines are kept; everything else is spread out so no day is overloaded.", "Сроки соблюдены, остальное распределено так, чтобы ни один день не был перегружен.", "Son tarixlər qorunub, qalanı elə paylanıb ki, heç bir gün yüklənməsin."),
    },
    chat: {
      // Keyword groups for the user's message (lowercased), per language.
      stuckRe: pick(/\b(procrastinat|can'?t start|cannot start|can'?t focus|stuck|lazy|no motivation|unmotivated|distract|overwhelm)/, /(прокрастин|не могу начать|не могу сосредоточ|застрял|лень|нет мотивац|отвлека|перегруж)/, /(təxirə sal|başlaya bilmirəm|fokuslana bilmirəm|ilişib qal|tənbəl|motivasiya yox|diqqətim dağıl|yüklənmişəm)/),
      tiredRe: pick(/\b(tired|exhausted|burn(ed|t)? ?out|sleepy|sick|no energy|drained)/, /(устал|выгор|хочу спать|сонн|заболел|болею|нет сил)/, /(yorğun|yorulmuşam|tükənmiş|yuxum gəlir|xəstə|enerjim yox|gücüm yox)/),
      nextRe: pick(/\b(what (should|do|can) i (do|start|work)|what('?s| is) next|where (do|should) i start|next task|what now)\b/, /(что (мне )?(делать|начать)|что дальше|с чего начать|следующ\S* задач)/, /(nə edim|nədən başlayım|bəs indi|növbəti tapşırıq|sonra nə)/),
      dayRe: pick(/\b(plan|schedule|organi[sz]e)\b.*\b(today|day)\b|\bplan my day\b/, /((план|распиш|спланир|организ)\S*.*(сегодня|день|дня)|(сегодня|день|дня)\S*.*(план|распиш|спланир))/, /(plan\S*.*gün|gün\S*.*plan)/),
      prioRe: pick(/\b(prioriti[sz]e|priority|most important|order)\b/, /(приорит|самое важное|по порядку|порядок)/, /(prioritet|ən vacib|sırala|ardıcıllıq)/),
      behindRe: pick(/\b(behind|late|missed|fell off|falling)\b/, /(отста|не успева|опазд|пропусти|сбил)/, /(geri qal|çatdıra bilmirəm|gecikirəm|buraxdım)/),
      weekRe: pick(/\b(week|weekly)\b/, /недел/, /həftə/),
      planRe: pick(/\bplan\b/, /(план|спланир)/, /plan/),
      xpRe: pick(/\b(xp|level|points|streak|freeze|bet)\b/, /(xp|уров|очк|серия|серию|заморозк|ставк)/, /(xp|səviyyə|xal|seriya|dondurma|mərc)/),
      stuckNone: pick("Starting is the hardest part. Write down the one thing you need to do, then do only its first two minutes. I’ll help you break it down: tell me what it is.", "Начать — самое трудное. Запишите одно дело, которое нужно сделать, и сделайте только первые две минуты. Я помогу разбить его на шаги: напишите, что это.", "Başlamaq ən çətinidir. Etməli olduğun bir işi yaz və yalnız ilk iki dəqiqəsini et. Addımlara bölməyə kömək edərəm: nə olduğunu yaz."),
      stuck1: pick("That’s normal, and the fix is to make the start tiny.", "Это нормально. Помогает сделать начало совсем маленьким.", "Bu normaldır. Çarəsi başlanğıcı çox kiçik etməkdir."),
      stuckTake: (title: string, why: string, step: string | null) => pick(
        `Take ${q(title)} (${why}). ${step ? `Do only this: ${q(step)}.` : "Do only the first two minutes: open it and write one line."}`,
        `Возьмите ${q(title)} (${why}). ${step ? `Сделайте только это: ${q(step)}.` : "Сделайте только первые две минуты: откройте и напишите одну строку."}`,
        `${q(title)} tapşırığını götür (${why}). ${step ? `Yalnız bunu et: ${q(step)}.` : "Yalnız ilk iki dəqiqəni et: aç və bir sətir yaz."}`),
      stuck3: pick("Start a 10-minute focus session. When the timer ends you can stop, guilt-free, and you’ll have earned XP. Most people keep going.", "Запустите 10-минутную сессию фокуса. Когда таймер закончится, можно остановиться без чувства вины — и XP уже заработан. Большинство продолжает.", "10 dəqiqəlik fokus sessiyası başlat. Taymer bitəndə rahatlıqla dayana bilərsən, XP artıq qazanılıb. Çoxları davam edir."),
      stuckOld: pick("It has been open a while, so if it still feels heavy, ask me to break it into smaller steps.", "Задача открыта давно, так что если она всё ещё кажется тяжёлой, попросите меня разбить её на шаги поменьше.", "Çoxdandır açıqdır, hələ də ağır gəlirsə, onu kiçik addımlara bölməyimi istə."),
      tired1: pick("Then today is about protecting the streak, not doing everything.", "Тогда сегодня задача — сохранить серию, а не сделать всё.", "Onda bu gün məqsəd hər şeyi etmək yox, seriyanı qorumaqdır."),
      tiredPick: (title: string, m: number) => pick(`Pick one light thing: ${q(title)} (about ${m} min).`, `Выберите одно лёгкое дело: ${q(title)} (около ${m} мин).`, `Bir yüngül iş seç: ${q(title)} (təxminən ${m} dəq).`),
      tiredAny: pick("Pick one light thing that takes 10 minutes.", "Выберите одно лёгкое дело на 10 минут.", "10 dəqiqəlik bir yüngül iş seç."),
      tired3: pick("Do one 10-minute session, then rest properly. Rest is part of the plan.", "Сделайте одну 10-минутную сессию, а потом нормально отдохните. Отдых — часть плана.", "Bir 10 dəqiqəlik sessiya et, sonra yaxşıca dincəl. İstirahət planın bir hissəsidir."),
      tiredFreeze: (k: number) => pick(`You also hold ${n(k, "freeze")} if you need the whole day off.`, `Если нужен целый выходной, у вас есть ещё ${n(k, "freeze")}.`, `Bütün günü istirahət etmək lazımdırsa, səndə ${n(k, "freeze")} da var.`),
      nextNone: pick("Nothing is open. What’s the one thing you need to get done today? Tell me and I’ll turn it into steps.", "Открытых задач нет. Какое одно дело нужно сделать сегодня? Напишите, и я разобью его на шаги.", "Açıq tapşırıq yoxdur. Bu gün hansı işi görməlisən? Yaz, addımlara bölüm."),
      nextDo: (title: string, why: string) => pick(`Do ${q(title)} next. It’s ${why}.`, `Следующей сделайте ${q(title)}: ${why}.`, `İndi ${q(title)} ilə məşğul ol: ${why}.`),
      nextAfter: (title: string, why: string) => pick(` After that: ${q(title)} (${why}).`, ` Потом: ${q(title)} (${why}).`, ` Sonra: ${q(title)} (${why}).`),
      xp1: (bal: number) => pick(`XP comes from finished focus sessions of 10+ minutes; ticking tasks off pays no XP. You have ${bal} XP to spend.`, `XP дают завершённые сессии фокуса от 10 минут; за отметку задачи XP не начисляется. У вас ${bal} XP.`, `XP 10+ dəqiqəlik tamamlanmış fokus sessiyalarından gəlir; tapşırığı işarələmək XP vermir. Səndə ${bal} XP var.`),
      xpBet: (done: number, target: number, status: string) => pick(`Your Focus Bet: ${done} of ${target} sessions this week (${status}).`, `Ваша ставка на фокус: ${done} из ${target} сессий на этой неделе.`, `Fokus mərcin: bu həftə ${target} sessiyadan ${done}.`),
      xpNoBet: pick("You can stake XP on a Focus Bet on the XP page: hit your weekly session target and get double back.", "На странице XP можно сделать ставку на фокус: выполните недельную цель по сессиям и получите вдвое больше.", "XP səhifəsində fokus mərci edə bilərsən: həftəlik sessiya hədəfinə çat və iki qat geri al."),
      xpFreeze: (k: number) => pick(`You hold ${n(k, "freeze")}, used automatically if you miss a day.`, `Заморозок серии у вас: ${k}. Они срабатывают автоматически, если вы пропустите день.`, `Səndə ${n(k, "freeze")} var, bir gün buraxsan avtomatik işləyir.`),
      xpNoFreeze: pick("A Streak Freeze (on the XP page) covers one missed day automatically.", "Заморозка серии (на странице XP) автоматически закрывает один пропущенный день.", "Seriya dondurması (XP səhifəsində) bir buraxılmış günü avtomatik örtür."),
      xpFast: (title: string) => pick(`Fastest XP right now: a 25-minute session on ${q(title)}.`, `Быстрее всего XP сейчас: 25-минутная сессия по ${q(title)}.`, `İndi ən tez XP: ${q(title)} üzərində 25 dəqiqəlik sessiya.`),
      remaining: (title: string, why: string) => pick(`${q(title)} is ${why}. Remaining steps:`, `${q(title)}: ${why}. Оставшиеся шаги:`, `${q(title)}: ${why}. Qalan addımlar:`),
      // Without an AI key, free-text goals are only understood in English. ru/az get an honest pointer instead.
      fallback: (top: string | null) => pick("",
        `Без AI я понимаю короткие запросы: «спланируй мой день», «что делать дальше», «расставь приоритеты», «я отстаю», «план на неделю».${top ? `\n\nСамое срочное сейчас: ${top}.` : ""}`,
        `AI olmadan qısa sorğuları başa düşürəm: “günümü planla”, “nə edim”, “prioritetləri sırala”, “geri qalıram”, “həftəlik plan”.${top ? `\n\nİndi ən təcili: ${top}.` : ""}`),
    },
  };
}
export type Words = ReturnType<typeof words>;
