// Translations of the built-in plan texts (pricing page, billing page), keyed by the English text in
// lib/server/config.ts. Pure module, unit tested. Text an admin edits in /admin isn't in the table, so it is
// shown exactly as written. Prices, limits and checkout never come from here. ru/az are drafts for a native
// speaker to review.

type Tr = { ru: string; az: string };

const TEXT: Record<string, Tr> = {
  // Plan names (tier names stay as brand names, except Free)
  "Free": { ru: "Бесплатный", az: "Pulsuz" },
  // Taglines
  "For everyone starting their productivity journey.": { ru: "Для всех, кто только начинает путь к продуктивности.", az: "Məhsuldarlıq yoluna yeni başlayan hər kəs üçün." },
  "For users who want to improve consistency.": { ru: "Для тех, кто хочет заниматься стабильнее.", az: "Daha ardıcıl olmaq istəyənlər üçün." },
  "For ambitious students, professionals and entrepreneurs.": { ru: "Для целеустремлённых учеников, специалистов и предпринимателей.", az: "İddialı şagirdlər, mütəxəssislər və sahibkarlar üçün." },
  "For users who want the complete ZERLAY experience.": { ru: "Для тех, кому нужен ZERLAY целиком.", az: "ZERLAY-in bütün imkanlarını istəyənlər üçün." },
  // Free highlights
  "Basic task management": { ru: "Базовое управление задачами", az: "Əsas tapşırıq idarəsi" },
  "5 AI requests daily": { ru: "5 запросов к ИИ в день", az: "Gündə 5 AI sorğusu" },
  "Basic AI task breakdown": { ru: "Базовая разбивка задач с ИИ", az: "AI ilə əsas tapşırıq bölgüsü" },
  "Daily dashboard": { ru: "Ежедневная панель", az: "Gündəlik panel" },
  "Basic XP and levelling": { ru: "Базовые XP и уровни", az: "Əsas XP və səviyyələr" },
  "Standard achievements": { ru: "Стандартные достижения", az: "Standart nailiyyətlər" },
  "Basic focus timer": { ru: "Базовый таймер фокуса", az: "Əsas fokus taymeri" },
  "Basic productivity analytics": { ru: "Базовая аналитика продуктивности", az: "Əsas məhsuldarlıq analitikası" },
  "Selected challenges": { ru: "Избранные челленджи", az: "Seçilmiş çağırışlar" },
  "3 practice tests a week": { ru: "3 пробных теста в неделю", az: "Həftədə 3 sınaq testi" },
  "Flashcards and join classes": { ru: "Карточки и вступление в классы", az: "Kartlar və siniflərə qoşulmaq" },
  "Basic exam prep": { ru: "Базовая подготовка к экзаменам", az: "İmtahana əsas hazırlıq" },
  // Silver highlights
  "20 AI requests daily": { ru: "20 запросов к ИИ в день", az: "Gündə 20 AI sorğusu" },
  "Personalised daily planning": { ru: "Персональный план на день", az: "Fərdi gündəlik planlama" },
  "AI task prioritisation": { ru: "Расстановка приоритетов с ИИ", az: "AI ilə prioritetləşdirmə" },
  "Weekly productivity reports": { ru: "Еженедельные отчёты о продуктивности", az: "Həftəlik məhsuldarlıq hesabatları" },
  "Advanced task categorisation": { ru: "Расширенные категории задач", az: "Genişləndirilmiş tapşırıq kateqoriyaları" },
  "Custom themes": { ru: "Свои темы оформления", az: "Fərdi mövzular" },
  "Detailed statistics": { ru: "Подробная статистика", az: "Ətraflı statistika" },
  "Additional challenges": { ru: "Дополнительные челленджи", az: "Əlavə çağırışlar" },
  "15 practice tests a week": { ru: "15 пробных тестов в неделю", az: "Həftədə 15 sınaq testi" },
  "Personalised exam study plans": { ru: "Персональные планы подготовки к экзаменам", az: "Fərdi imtahan hazırlıq planları" },
  "Silver profile badge": { ru: "Значок Silver в профиле", az: "Profildə Silver nişanı" },
  // Gold highlights
  "60 AI requests daily": { ru: "60 запросов к ИИ в день", az: "Gündə 60 AI sorğusu" },
  "Advanced AI Accountability Coach": { ru: "Расширенный ИИ-коуч", az: "Genişləndirilmiş AI kouç" },
  "Adaptive Execution Mode": { ru: "Адаптивный режим выполнения", az: "Adaptiv icra rejimi" },
  "AI weekly and monthly plans": { ru: "Планы с ИИ на неделю и месяц", az: "AI ilə həftəlik və aylıq planlar" },
  "Smart schedule optimisation": { ru: "Умная оптимизация расписания", az: "Ağıllı cədvəl optimallaşdırması" },
  "Advanced productivity analytics": { ru: "Расширенная аналитика продуктивности", az: "Genişləndirilmiş məhsuldarlıq analitikası" },
  "Unlimited active projects": { ru: "Без ограничения активных проектов", az: "Limitsiz aktiv layihələr" },
  "Custom recurring workflows": { ru: "Свои повторяющиеся задачи", az: "Fərdi təkrarlanan iş axınları" },
  "Personalised AI recommendations": { ru: "Персональные рекомендации ИИ", az: "Fərdi AI tövsiyələri" },
  "Exclusive Gold achievements and themes": { ru: "Эксклюзивные достижения и темы Gold", az: "Eksklüziv Gold nailiyyətləri və mövzuları" },
  "Tests from PDFs, notes and text": { ru: "Тесты из PDF, конспектов и текста", az: "PDF, qeydlər və mətndən testlər" },
  "Advanced tutor and weak-topic analysis": { ru: "Расширенный репетитор и разбор слабых тем", az: "Genişləndirilmiş repetitor və zəif mövzuların təhlili" },
  "Adaptive revision": { ru: "Адаптивное повторение", az: "Adaptiv təkrar" },
  "Gold profile badge": { ru: "Значок Gold в профиле", az: "Profildə Gold nişanı" },
  // Diamond highlights
  "150 AI requests daily": { ru: "150 запросов к ИИ в день", az: "Gündə 150 AI sorğusu" },
  "Advanced personalised AI coaching": { ru: "Расширенный персональный ИИ-коучинг", az: "Genişləndirilmiş fərdi AI kouçinq" },
  "Multi-goal optimisation": { ru: "Работа с несколькими целями", az: "Bir neçə məqsədin optimallaşdırılması" },
  "Long-term AI planning": { ru: "Долгосрочное планирование с ИИ", az: "AI ilə uzunmüddətli planlama" },
  "Advanced productivity insights": { ru: "Глубокие выводы о продуктивности", az: "Dərin məhsuldarlıq təhlilləri" },
  "Priority access to new features": { ru: "Приоритетный доступ к новым функциям", az: "Yeni funksiyalara prioritet giriş" },
  "Exclusive Diamond themes and animations": { ru: "Эксклюзивные темы и анимации Diamond", az: "Eksklüziv Diamond mövzuları və animasiyaları" },
  "Premium challenges": { ru: "Премиум-челленджи", az: "Premium çağırışlar" },
  "Early access to experimental features": { ru: "Ранний доступ к экспериментальным функциям", az: "Eksperimental funksiyalara erkən giriş" },
  "Long-term exam planning (up to 120 days)": { ru: "Долгая подготовка к экзаменам (до 120 дней)", az: "Uzunmüddətli imtahan planı (120 günə qədər)" },
  "Diamond profile badge": { ru: "Значок Diamond в профиле", az: "Profildə Diamond nişanı" },
  // Comparison table rows
  "AI requests per day": { ru: "Запросов к ИИ в день", az: "Gündə AI sorğuları" },
  "Task management, XP, levels, streaks": { ru: "Задачи, XP, уровни, серии", az: "Tapşırıqlar, XP, səviyyələr, seriyalar" },
  "AI task breakdown": { ru: "Разбивка задач с ИИ", az: "AI ilə tapşırıq bölgüsü" },
  "Active projects": { ru: "Активные проекты", az: "Aktiv layihələr" },
  "Analytics history": { ru: "История аналитики", az: "Analitika tarixçəsi" },
  "AI weekly & monthly plans": { ru: "Планы с ИИ на неделю и месяц", az: "AI ilə həftəlik və aylıq planlar" },
  "Multi-goal & long-term AI planning": { ru: "Несколько целей и долгосрочные планы с ИИ", az: "Bir neçə məqsəd və AI ilə uzunmüddətli planlama" },
  "Flashcards, AI tutor, joining classes": { ru: "Карточки, ИИ-репетитор, вступление в классы", az: "Kartlar, AI repetitor, siniflərə qoşulmaq" },
  "Practice tests per week": { ru: "Пробных тестов в неделю", az: "Həftədə sınaq testləri" },
  "Exam prep: countdown, readiness, reminders": { ru: "Подготовка к экзаменам: отсчёт, готовность, напоминания", az: "İmtahana hazırlıq: geri sayım, hazırlıq, xatırlatmalar" },
  "Personalised exam plans (level, minutes per day)": { ru: "Персональные планы к экзаменам (уровень, минут в день)", az: "Fərdi imtahan planları (səviyyə, gündə dəqiqə)" },
  "Exam plan length": { ru: "Длина плана к экзамену", az: "İmtahan planının müddəti" },
  "Tests from PDFs, notes and pasted text": { ru: "Тесты из PDF, конспектов и вставленного текста", az: "PDF, qeydlər və yapışdırılmış mətndən testlər" },
  "Advanced tutor (advanced level, practice, what next)": { ru: "Расширенный репетитор (сложный уровень, практика, что дальше)", az: "Genişləndirilmiş repetitor (yüksək səviyyə, məşq, sonra nə)" },
  "Weak-topic analysis and tests": { ru: "Разбор слабых тем и тесты по ним", az: "Zəif mövzuların təhlili və testlər" },
  "Adaptive revision (rebalance missed days)": { ru: "Адаптивное повторение (перераспределяет пропущенные дни)", az: "Adaptiv təkrar (buraxılmış günləri yenidən bölür)" },
  "Exclusive themes": { ru: "Эксклюзивные темы", az: "Eksklüziv mövzular" },
  // Comparison table values
  "Unlimited": { ru: "Без ограничений", az: "Limitsiz" },
  "Full history": { ru: "Вся история", az: "Bütün tarixçə" },
  "1 year": { ru: "1 год", az: "1 il" },
  "Selected": { ru: "Избранные", az: "Seçilmiş" },
  "More": { ru: "Больше", az: "Daha çox" },
  "All": { ru: "Все", az: "Hamısı" },
  // ZERLAY EDU tiers
  "Classroom": { ru: "Класс", az: "Sinif" },
  "Department": { ru: "Кафедра", az: "Kafedra" },
  "School": { ru: "Школа", az: "Məktəb" },
  "Up to 40 students": { ru: "До 40 учеников", az: "40 şagirdə qədər" },
  "Up to 300 students": { ru: "До 300 учеников", az: "300 şagirdə qədər" },
  "300+ students": { ru: "300+ учеников", az: "300+ şagird" },
  "Up to 30 classes per teacher": { ru: "До 30 классов на учителя", az: "Hər müəllimə 30 sinfə qədər" },
  "Homework, feedback and class stats": { ru: "Домашние задания, отзывы и статистика класса", az: "Ev tapşırıqları, rəy və sinif statistikası" },
  "CSV export": { ru: "Выгрузка в CSV", az: "CSV ixracı" },
  "Everything in Classroom": { ru: "Всё из тарифа «Класс»", az: "«Sinif»dəki hər şey" },
  "Several teachers": { ru: "Несколько учителей", az: "Bir neçə müəllim" },
  "Shared class templates": { ru: "Общие шаблоны классов", az: "Ortaq sinif şablonları" },
  "Everything in Department": { ru: "Всё из тарифа «Кафедра»", az: "«Kafedra»dakı hər şey" },
  "School-wide reports": { ru: "Отчёты по всей школе", az: "Bütün məktəb üzrə hesabatlar" },
  "Onboarding help": { ru: "Помощь с подключением", az: "Qoşulmaqda kömək" },
};

/** The plan text in the visitor's language; English and unknown (admin-edited) text come back as written. */
export function planText(text: string, locale: string): string {
  if (locale !== "ru" && locale !== "az") return text;
  return TEXT[text]?.[locale] ?? text;
}

export const planTextKeys = (): string[] => Object.keys(TEXT);
