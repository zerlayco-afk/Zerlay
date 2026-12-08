// Translations of notification text. Notifications are stored in English (lib/server/engine.ts,
// reminders.ts, social.ts) and translated when shown, so a user who changes language sees old ones in the
// new language too. Pure module, unit tested. Unknown text stays as stored.
// Not listed on purpose: subscription and payment notifications (payment-related changes need the owner's OK).
import { catalogText } from "./catalog.ts";

type Tr = { ru: string; az: string };
type Rule = [RegExp, Tr];

// $1, $2 are the captured parts. "$c1" means: the captured part, translated as a catalog name.
const RULES: Rule[] = [
  [/^Exam tomorrow: (.+)$/, { ru: "Экзамен завтра: $1", az: "İmtahan sabahdır: $1" }],
  [/^Exam in (\d+) days: (.+)$/, { ru: "Экзамен через $1 дн.: $2", az: "$1 gündən sonra imtahan: $2" }],
  [/^Check your readiness and take a practice test\.$/, { ru: "Проверьте готовность и пройдите пробный тест.", az: "Hazırlığını yoxla və sınaq testi keç." }],
  [/^Parent link request$/, { ru: "Запрос на родительскую связь", az: "Valideyn bağlantısı sorğusu" }],
  [/^Parent link approved$/, { ru: "Родительская связь подтверждена", az: "Valideyn bağlantısı təsdiqləndi" }],
  [/^Parent link ended$/, { ru: "Родительская связь завершена", az: "Valideyn bağlantısı bitdi" }],
  [/^(.+) entered your parent code\. Approve or decline in Settings\.$/, { ru: "$1 ввёл(а) ваш родительский код. Подтвердите или отклоните в настройках.", az: "$1 valideyn kodunu daxil etdi. Ayarlarda təsdiqlə və ya rədd et." }],
  [/^(.+) approved your link\. You can see their study summary now\.$/, { ru: "$1 подтвердил(а) связь. Теперь вам видна сводка по учёбе.", az: "$1 bağlantını təsdiqlədi. İndi təhsil xülasəsini görə bilərsən." }],
  [/^(.+) ended the parent link\.$/, { ru: "$1 завершил(а) родительскую связь.", az: "$1 valideyn bağlantısını bitirdi." }],
  [/^Announcement: (.+)$/, { ru: "Объявление: $1", az: "Elan: $1" }],
  [/^Homework submitted: (.+)$/, { ru: "Домашнее задание сдано: $1", az: "Ev tapşırığı təhvil verildi: $1" }],
  [/^Feedback on (.+)$/, { ru: "Отзыв на «$1»", az: "“$1” üzrə rəy" }],
  [/^Submitted by (.+) in (.+)\.$/, { ru: "Сдал(а): $1, класс «$2».", az: "Təhvil verdi: $1, “$2” sinfi." }],
  [/^New join request: (.+)$/, { ru: "Новая заявка в класс: $1", az: "Sinifə yeni sorğu: $1" }],
  [/^(.+) wants to join\. Approve or decline on the class page\.$/, { ru: "$1 хочет вступить. Одобрите или отклоните на странице класса.", az: "$1 qoşulmaq istəyir. Sinif səhifəsində təsdiqlə və ya rədd et." }],
  [/^You joined (.+)$/, { ru: "Вы вступили в класс «$1»", az: "“$1” sinfinə qoşuldun" }],
  [/^Your teacher approved your request\. Assignments are in your task list\.$/, { ru: "Учитель одобрил вашу заявку. Задания уже в вашем списке задач.", az: "Müəllim sorğunu təsdiqlədi. Tapşırıqlar siyahındadır." }],
  [/^New assignment: (.+)$/, { ru: "Новое задание: $1", az: "Yeni tapşırıq: $1" }],
  [/^From (.+)\.$/, { ru: "Класс: $1.", az: "Sinif: $1." }],
  [/^Focus session completed: \+(\d+) XP$/, { ru: "Сессия фокуса завершена: +$1 XP", az: "Fokus sessiyası tamamlandı: +$1 XP" }],
  [/^You focused for (\d+) minutes on “(.+)”\.$/, { ru: "Вы сосредоточились на $1 мин: «$2».", az: "$1 dəqiqə fokuslandın: “$2”." }],
  [/^You focused for (\d+) minutes\.$/, { ru: "Вы сосредоточились на $1 мин.", az: "$1 dəqiqə fokuslandın." }],
  [/^Streak Freeze used: your (\d+)-day streak is safe$/, { ru: "Заморозка серии сработала: серия $1 дн. сохранена", az: "Seriya dondurması işlədi: $1 günlük seriyan qorunub" }],
  [/^One freeze covered the day you missed\. (\d+) left\.$/, { ru: "Одна заморозка закрыла пропущенный день. Осталось: $1.", az: "Bir dondurma buraxdığın günü örtdü. Qalıb: $1." }],
  [/^(\d+) freezes covered the \d+ days you missed\. (\d+) left\.$/, { ru: "Заморозки закрыли пропущенные дни ($1). Осталось: $2.", az: "$1 dondurma buraxdığın günləri örtdü. Qalıb: $2." }],
  [/^(\d+)-day streak! \+(\d+) XP$/, { ru: "Серия $1 дн.! +$2 XP", az: "$1 günlük seriya! +$2 XP" }],
  [/^Consistency pays off\. Keep it healthy, not perfect\.$/, { ru: "Постоянство окупается. Держите здоровый темп, а не идеальный.", az: "Ardıcıllıq öz bəhrəsini verir. Mükəmməl yox, sağlam tempi saxla." }],
  [/^Perfect day! \+(\d+) XP$/, { ru: "Идеальный день! +$1 XP", az: "Mükəmməl gün! +$1 XP" }],
  [/^You finished everything planned for today\.$/, { ru: "Вы выполнили всё, что планировали на сегодня.", az: "Bu gün üçün planladığın hər şeyi bitirdin." }],
  [/^Weekly goal reached! \+(\d+) XP$/, { ru: "Недельная цель достигнута! +$1 XP", az: "Həftəlik hədəfə çatdın! +$1 XP" }],
  [/^You reached a new level\.$/, { ru: "Вы достигли нового уровня.", az: "Yeni səviyyəyə çatdın." }],
  [/^Achievement unlocked: (.+)$/, { ru: "Достижение открыто: $c1", az: "Nailiyyət açıldı: $c1" }],
  [/^Challenge complete: (.+)$/, { ru: "Челлендж выполнен: $c1", az: "Çağırış tamamlandı: $c1" }],
  [/^Claim your XP reward on the Challenges page\.$/, { ru: "Заберите награду XP на странице «Челленджи».", az: "XP mükafatını Çağırışlar səhifəsində al." }],
  [/^Focus Bet won: \+(\d+) XP back$/, { ru: "Ставка на фокус выиграна: вернулось +$1 XP", az: "Fokus mərci qazanıldı: +$1 XP geri qayıtdı" }],
  [/^You finished (\d+) focus sessions\. Your (\d+) XP stake came back doubled\.$/, { ru: "Вы завершили $1 сессий фокуса. Ставка $2 XP вернулась вдвойне.", az: "$1 fokus sessiyası bitirdin. $2 XP mərcin ikiqat geri qayıtdı." }],
  [/^Focus Bet lost$/, { ru: "Ставка на фокус проиграна", az: "Fokus mərci uduzuldu" }],
  [/^The week ended before (\d+) focus sessions, so the (\d+) XP stake is gone\. Try a smaller target next week\.$/, { ru: "Неделя закончилась раньше, чем вы набрали $1 сессий, поэтому ставка $2 XP сгорела. На следующей неделе попробуйте цель поменьше.", az: "Həftə $1 fokus sessiyasından əvvəl bitdi, ona görə $2 XP mərc yandı. Gələn həftə daha kiçik hədəf sına." }],
  [/^(\d+) tasks due soon$/, { ru: "Скоро срок у задач: $1", az: "Tezliklə son tarix: $1 tapşırıq" }],
  [/^Open Tasks to plan them\.$/, { ru: "Откройте «Задачи», чтобы их распланировать.", az: "Planlamaq üçün Tapşırıqlar bölməsini aç." }],
  [/^Due today: (.+)$/, { ru: "Срок сегодня: $1", az: "Bu gün son tarix: $1" }],
  [/^Due tomorrow: (.+)$/, { ru: "Срок завтра: $1", az: "Sabah son tarix: $1" }],
  [/^(\d+) overdue tasks?$/, { ru: "Просроченные задачи: $1", az: "Gecikmiş tapşırıq: $1" }],
  [/^Pick one small step, or reschedule what no longer fits\.$/, { ru: "Выберите один маленький шаг или перенесите то, что уже не помещается.", az: "Bir kiçik addım seç və ya artıq sığmayanın vaxtını dəyiş." }],
  [/^(.+) sent you a friend request$/, { ru: "$1 отправляет вам заявку в друзья", az: "$1 sənə dostluq sorğusu göndərdi" }],
  [/^(.+) accepted your friend request$/, { ru: "$1 принимает вашу заявку в друзья", az: "$1 dostluq sorğunu qəbul etdi" }],
  [/^(.+) invited you to “(.+)”$/, { ru: "$1 приглашает вас в «$2»", az: "$1 səni “$2” yarışına dəvət etdi" }],
];

const LEVEL: Tr = { ru: "Уровень $1: $2", az: "Səviyyə $1: $2" };

/** A notification title or body in the user's language. `levelName` translates a default level name. */
export function notificationText(text: string, locale: string, levelName?: (level: number, name: string) => string): string {
  if (!text || (locale !== "ru" && locale !== "az")) return text;
  const lv = text.match(/^Level (\d+): (.+)$/);
  if (lv) return LEVEL[locale].replace("$1", lv[1]).replace("$2", levelName ? levelName(Number(lv[1]), lv[2]) : lv[2]);
  for (const [re, tr] of RULES) {
    const m = text.match(re);
    if (m) return tr[locale].replace(/\$(c?)(\d)/g, (_, c: string, i: string) => (c ? catalogText(m[Number(i)] ?? "", locale) : m[Number(i)] ?? ""));
  }
  return text;
}
