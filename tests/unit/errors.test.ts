import { test } from "node:test";
import assert from "node:assert/strict";
import { translateError } from "../../lib/i18n/errors.ts";

test("translateError: exact messages, templates, fallbacks", () => {
  assert.equal(translateError("Task not found.", "ru"), "Задача не найдена.");
  assert.equal(translateError("Task not found.", "az"), "Tapşırıq tapılmadı.");
  assert.equal(translateError("Task not found.", "en"), "Task not found.");
  assert.equal(translateError("You need 40 more XP for this.", "ru"), "Для этого нужно ещё 40 XP.");
  assert.equal(
    translateError("This item unlocks at level 5. You’re level 2.", "az"),
    "Bu əşya üçün səviyyə 5 lazımdır. Səviyyən: 2.",
  );
  assert.equal(translateError("Finish the 1 open task in this project first.", "ru"), "Сначала выполните открытые задачи проекта: 1.");
  assert.equal(
    translateError("Weekly AI review is part of a higher plan. On Free you can break down tasks, plan your day and get end-of-day reports.", "ru"),
    "«Недельный AI-обзор» входит в более высокий тариф. На Free можно разбивать задачи, планировать день и получать отчёт за день.",
  );
  assert.equal(translateError("Some unknown message.", "ru"), "Some unknown message.");
});

import { catalogText } from "../../lib/i18n/catalog.ts";
test("catalogText: built-in names translate, other text stays", () => {
  assert.equal(catalogText("First Task", "ru"), "Первая задача");
  assert.equal(catalogText("Deep Work (Gold)", "az"), "Dərin iş (Gold)");
  assert.equal(catalogText("First Task", "en"), "First Task");
  assert.equal(catalogText("My own challenge", "ru"), "My own challenge");
});

import { notificationText } from "../../lib/i18n/notifications.ts";
test("notificationText: patterns, catalog names, levels, fallbacks", () => {
  assert.equal(notificationText("Focus session completed: +30 XP", "ru"), "Сессия фокуса завершена: +30 XP");
  assert.equal(notificationText("Achievement unlocked: First Task", "az"), "Nailiyyət açıldı: İlk tapşırıq");
  assert.equal(notificationText("Level 2: Starter", "ru", () => "Стартер"), "Уровень 2: Стартер");
  assert.equal(notificationText("1 overdue task", "ru"), "Просроченные задачи: 1");
  assert.equal(notificationText("Your Gold plan is active", "ru"), "Your Gold plan is active");
  assert.equal(notificationText("Focus session completed: +30 XP", "en"), "Focus session completed: +30 XP");
});
