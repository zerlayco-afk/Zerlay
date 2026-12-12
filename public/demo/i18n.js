/*
 * Russian and Azerbaijani for the interactive tour (public/demo/index.html).
 * The tour renders English; this layer replaces visible text and text attributes after every render,
 * using exact phrases and number patterns. The Plans screen and the simulated checkout are left in
 * English (marked data-i18n-skip) until the owner approves changes around payments.
 * Language: ?lang=, then the site's NEXT_LOCALE cookie, then the browser language, else English.
 * Drafts: need a native-speaker review.
 */
(() => {
  const pick = (v) => (v === "ru" || v === "az" || v === "en" ? v : null);
  const cookie = (document.cookie.match(/(?:^|; )NEXT_LOCALE=([a-z]+)/) || [])[1];
  const LANG = pick(new URLSearchParams(location.search).get("lang")) || pick(cookie) || pick((navigator.language || "").slice(0, 2)) || "en";
  window.ZERLAY_LANG = LANG;
  if (LANG === "en") return;
  document.documentElement.lang = LANG;

  // Phrase dictionary for this language: i18n-ru.js or i18n-az.js, loaded just before this file.
  const D = window.ZERLAY_I18N || {};
  const ru = LANG === "ru";
  const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
  const low1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  /** Phrases with numbers or names. Each returns the translation or undefined. */
  const PATTERNS = [
    [/^XP is paid when the timer finishes: (.+)\. In the app the server times every session; this demo’s timer runs (\d+)× faster\.$/, (m) => ru ? `XP начисляется, когда таймер заканчивается: ${m[1].replace(/ min /g, " мин ")}. В приложении каждую сессию засекает сервер; таймер в этом демо идёт в ${m[2]} раз быстрее.` : `XP taymer bitəndə verilir: ${m[1].replace(/ min /g, " dəq ")}. Tətbiqdə hər sessiyanın vaxtını server ölçür; bu demonun taymeri ${m[2]} dəfə sürətli işləyir.`],
    [/^Demo speed: 1 second counts as (\d+)\. In the app the timer runs in real time on the server\.$/, (m) => ru ? `Скорость демо: 1 секунда считается за ${m[1]}. В приложении таймер идёт в реальном времени на сервере.` : `Demo sürəti: 1 saniyə ${m[1]} saniyə sayılır. Tətbiqdə taymer serverdə real vaxtla işləyir.`],
    [/^Sessions of (\d+)\+ minutes earn XP$/, (m) => ru ? `Сессии от ${m[1]} минут приносят XP` : `${m[1]}+ dəqiqəlik sessiyalar XP qazandırır`],
    [/^Sessions of (\d+) minutes or more earn XP\.$/, (m) => ru ? `Сессии от ${m[1]} минут приносят XP.` : `${m[1]} dəqiqə və daha uzun sessiyalar XP qazandırır.`],
    [/^Turn focus into light: earn XP in a (\d+)-second demo sprint and wake up your first beacon\.$/, (m) => ru ? `Превратите фокус в свет: получите XP в ${m[1]}-секундном демо-спринте и разбудите свой первый маяк.` : `Fokusu işığa çevir: ${m[1]} saniyəlik demo sprintdə XP qazan və ilk mayakını oyat.`],
    [/^shortened to (\d+) s$/, (m) => ru ? `сокращён до ${m[1]} с` : `${m[1]} saniyəyə qısaldılıb`],
    [/^Revive for (\d+) XP$/, (m) => ru ? `Оживить за ${m[1]} XP` : `${m[1]} XP-yə oyat`],
    [/^Demo only: this (\d+)-second sprint pays a \+(\d+) XP demo bonus\. In the app, XP comes from real focus sessions \((\d+) min = \+(\d+) XP\)\.$/, (m) => ru ? `Только в демо: этот ${m[1]}-секундный спринт даёт демо-бонус +${m[2]} XP. В приложении XP дают настоящие фокус-сессии (${m[3]} мин = +${m[4]} XP).` : `Yalnız demoda: bu ${m[1]} saniyəlik sprint +${m[2]} XP demo bonusu verir. Tətbiqdə XP real fokus sessiyalarından gəlir (${m[3]} dəq = +${m[4]} XP).`],
    [/^In the demo one purchase wakes this mini system\. In your account each of the (\d+) worlds wakes separately with XP from focus, and your streak lights the star\.$/, (m) => ru ? `В демо одна покупка будит всю эту мини-систему. В вашем аккаунте каждый из ${m[1]} миров пробуждается отдельно за XP из фокуса, а серия зажигает звезду.` : `Demoda bir alış bu mini sistemi oyadır. Hesabında ${m[1]} dünyanın hər biri fokusdan gələn XP ilə ayrıca oyanır, seriyan isə ulduzu yandırır.`],
    [/^Difficulty: (easy|medium|difficult)$/, (m) => ru ? `Сложность: ${{ easy: "лёгкая", medium: "средняя", difficult: "высокая" }[m[1]]}` : `Çətinlik: ${{ easy: "asan", medium: "orta", difficult: "yüksək" }[m[1]]}`],
    [/^\+(\d+) XP$/, (m) => `+${m[1]} XP`],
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
    [/^Step (\d+) of (\d+)$/, (m) => ru ? `Шаг ${m[1]} из ${m[2]}` : `Addım ${m[1]} / ${m[2]}`],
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
    document.documentElement.classList.remove("i18n-wait"); // the page loader hid the body until translated
    new MutationObserver((list) => { list.forEach((r) => {
      if (r.type === "characterData") localize(r.target);
      else r.addedNodes.forEach((n) => localize(n));
    }); plansNote(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
