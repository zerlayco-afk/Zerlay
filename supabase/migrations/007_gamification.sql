-- Stage 4: more achievements, challenges (including community scope) and level requirements in the store.
-- Safe to re-run.

insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort) values
 ('first-project',        'First Project',        'Finish your first project (every task done).',        'FolderCheck', '{"type":"projects_completed","count":1}', 25, 'free', 10),
 ('project-finisher',     'Project Finisher',     'Finish 5 projects.',                                  'Flag',        '{"type":"projects_completed","count":5}', 100, 'free', 11),
 ('first-focus',          'First Focus Session',  'Finish a focus session of at least 10 minutes.',      'Hourglass',   '{"type":"focus_sessions","count":1}',     10, 'free', 12),
 ('focus-master',         'Focus Master',         'Log 50 hours of focus sessions.',                     'Brain',       '{"type":"focus_hours","count":50}',      200, 'free', 13),
 ('streak-30',            '30-Day Streak',        'Keep a 30-day streak.',                               'Flame',       '{"type":"streak","count":30}',           150, 'free', 14),
 ('consistency-champion', 'Consistency Champion', 'Reach your weekly goal 4 times.',                     'Award',       '{"type":"weekly_goal","count":4}',       120, 'free', 15)
on conflict (id) do nothing;

-- Clearer names for the existing milestones the brief lists.
update achievements set name = 'First Task' where id = 'first-step' and name = 'First Step';
update achievements set name = '10 Tasks' where id = 'getting-started' and name = 'Getting Started';
update achievements set name = '50 Tasks' where id = 'unstoppable' and name = 'Unstoppable';
update achievements set name = '100 Tasks' where id = 'productivity-master' and name = 'Productivity Master';
update achievements set name = 'First Weekly Goal' where id = 'weekly-warrior' and name = 'Weekly Warrior';
update achievements set name = '7-Day Streak' where id = 'consistency' and name = 'Consistency';
update achievements set description = 'Finish 10 focus sessions of at least 10 minutes.' where id = 'focused-mind';

insert into challenges (slug, name, description, metric, metric_param, target, duration_days, difficulty, xp_reward, tier_required, scope) values
 ('five-today',        'Five Today',             'Complete 5 tasks today.',                                              'tasks_completed',    null, 5, 1,  'easy',   40,  'free', 'individual'),
 ('focus-five',        'Focus Five',             'Finish 5 focus sessions of at least 10 minutes within 7 days.',       'focus_sessions',     null, 5, 7,  'medium', 120, 'free', 'individual'),
 ('ship-a-project',    'Ship a Project',         'Finish one project (every task done) within 14 days.',                 'projects_completed', null, 1, 14, 'medium', 100, 'free', 'individual'),
 ('community-sprint',  'Community Sprint',       'Everyone who joins works toward the same week. Complete 10 tasks in 7 days; the page shows how many tasks all participants finished together.', 'tasks_completed', null, 10, 7, 'medium', 150, 'free', 'community'),
 ('community-focus',   'Community Focus Week',   'Log 5 hours of focus in 7 days alongside everyone else who joins. Combined focus time is shown on the page.', 'focus_minutes', null, 300, 7, 'hard', 200, 'free', 'community')
on conflict (slug) do nothing;

-- Some store items need a minimum level before they can be bought.
update store_items set min_level = 3 where id in ('frame-aurora', 'bg-aurora') and min_level = 1;
update store_items set min_level = 4 where id in ('avatar-crown') and min_level = 1;
update store_items set min_level = 6 where id in ('title-zero-delay') and min_level = 1;
