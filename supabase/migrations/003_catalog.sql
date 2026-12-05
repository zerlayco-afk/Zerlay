-- Catalog data: achievements, store items, challenges. Safe to re-run.

insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort) values
 ('first-step',          'First Step',          'Complete your first task.',                         'Footprints',   '{"type":"tasks_completed","count":1}',   10, 'free', 1),
 ('getting-started',     'Getting Started',     'Complete 10 tasks.',                                'Rocket',       '{"type":"tasks_completed","count":10}',  30, 'free', 2),
 ('perfect-day',         'Perfect Day',         'Complete every task planned for a day (at least 3).','Sun',          '{"type":"perfect_day","count":1}',       40, 'free', 3),
 ('consistency',         'Consistency',         'Keep a 7-day streak.',                              'Flame',        '{"type":"streak","count":7}',            50, 'free', 4),
 ('focused-mind',        'Focused Mind',        'Finish 10 focus sessions.',                         'Timer',        '{"type":"focus_sessions","count":10}',   40, 'free', 5),
 ('weekly-warrior',      'Weekly Warrior',      'Reach your weekly goal.',                           'Swords',       '{"type":"weekly_goal","count":1}',       60, 'free', 6),
 ('unstoppable',         'Unstoppable',         'Complete 50 tasks.',                                'Zap',          '{"type":"tasks_completed","count":50}',  80, 'free', 7),
 ('productivity-master', 'Productivity Master', 'Complete 100 tasks.',                               'Crown',        '{"type":"tasks_completed","count":100}', 150, 'free', 8),
 ('level-5',             'Disciplined',         'Reach level 5.',                                    'Medal',        '{"type":"level","count":5}',             50, 'free', 9),
 ('gold-deep-work',      'Deep Work (Gold)',    'Log 25 hours of focus. Gold and Diamond members.',  'Gem',          '{"type":"focus_hours","count":25}',     120, 'gold', 20),
 ('gold-planner',        'Master Planner (Gold)','Complete 30 tasks before their due date. Gold and Diamond members.', 'CalendarCheck', '{"type":"on_time_tasks","count":30}', 120, 'gold', 21)
on conflict (id) do nothing;

insert into store_items (id, name, description, category, price_xp, tier_required, preview, sort) values
 -- avatars
 ('avatar-rocket', 'Rocket avatar',   'For people who launch before they feel ready.', 'avatar', 120, 'free', '{"icon":"Rocket","from":"#8b5cf6","to":"#6d28d9"}', 1),
 ('avatar-bolt',   'Bolt avatar',     'Zero delay, in avatar form.',                   'avatar', 120, 'free', '{"icon":"Zap","from":"#fb923c","to":"#f472b6"}', 2),
 ('avatar-leaf',   'Leaf avatar',     'Calm, steady growth.',                          'avatar', 120, 'free', '{"icon":"Leaf","from":"#4ade80","to":"#16a34a"}', 3),
 ('avatar-moon',   'Night owl avatar','For focused late sessions.',                    'avatar', 150, 'free', '{"icon":"Moon","from":"#60a5fa","to":"#4338ca"}', 4),
 ('avatar-crown',  'Crown avatar',    'You earned it.',                                'avatar', 400, 'free', '{"icon":"Crown","from":"#facc15","to":"#fb923c"}', 5),
 -- frames
 ('frame-violet',  'Violet frame',    'A clean violet ring around your avatar.', 'frame', 200, 'free', '{"ring":"#8b5cf6"}', 10),
 ('frame-ember',   'Ember frame',     'Warm orange-to-pink ring.',                      'frame', 250, 'free', '{"ring":"linear-gradient(135deg,#fb923c,#f472b6)"}', 11),
 ('frame-aurora',  'Aurora frame',    'Green-to-blue gradient ring.',                   'frame', 350, 'free', '{"ring":"linear-gradient(135deg,#4ade80,#60a5fa,#8b5cf6)"}', 12),
 -- titles
 ('title-early-bird', 'Title: Early Bird',  'Shown under your name.', 'title', 100, 'free', '{"text":"Early Bird"}', 20),
 ('title-deep-worker','Title: Deep Worker', 'Shown under your name.', 'title', 150, 'free', '{"text":"Deep Worker"}', 21),
 ('title-finisher',   'Title: The Finisher','Shown under your name.', 'title', 200, 'free', '{"text":"The Finisher"}', 22),
 ('title-zero-delay', 'Title: Zero Delay',  'Shown under your name.', 'title', 500, 'free', '{"text":"Zero Delay"}', 23),
 -- badges
 ('badge-spark',   'Spark badge',     'A small spark next to your name.',  'badge', 150, 'free', '{"icon":"Sparkles","color":"#c4b5fd"}', 30),
 ('badge-shield',  'Shield badge',    'Shows you protect your focus time.','badge', 200, 'free', '{"icon":"Shield","color":"#60a5fa"}', 31),
 -- accent themes
 ('accent-emerald','Emerald accent',  'Swap the ember accent for a fresh green.', 'accent', 250, 'free', '{"accent":"emerald","swatch":["#34d399","#059669"]}', 40),
 ('accent-ocean',  'Ocean accent',    'A calm blue accent.',                   'accent', 250, 'free', '{"accent":"ocean","swatch":["#60a5fa","#2563eb"]}', 41),
 ('accent-sunset', 'Sunset accent',   'Deep coral-red accent, redder than the default ember.', 'accent', 250, 'free', '{"accent":"sunset","swatch":["#f6927a","#d94a35"]}', 42),
 ('accent-rose',   'Rose accent',     'Soft pink accent.',                     'accent', 250, 'free', '{"accent":"rose","swatch":["#f472b6","#db2777"]}', 43),
 -- backgrounds
 ('bg-nebula',     'Nebula background',  'A soft violet glow behind your workspace.', 'background', 300, 'free', '{"bg":"nebula"}', 50),
 ('bg-aurora',     'Aurora background',  'Green and blue light at the edges.',        'background', 350, 'free', '{"bg":"aurora"}', 51),
 ('bg-grid',       'Blueprint background','A subtle grid for planners.',              'background', 200, 'free', '{"bg":"grid"}', 52),
 -- productivity add-ons
 ('widget-heatmap',  'Activity heatmap widget', 'Adds a 12-week activity heatmap to your dashboard.', 'widget', 300, 'free', '{"widget":"heatmap"}', 60),
 ('widget-countdown','Deadline countdown widget','Adds a countdown to your nearest deadline.',          'widget', 250, 'free', '{"widget":"countdown"}', 61),
 ('layout-compact',  'Compact layout',          'A denser dashboard layout for power users.',          'layout', 300, 'free', '{"layout":"compact"}', 70),
 ('effect-confetti', 'Celebration effect',      'Confetti when you finish all tasks for the day.',     'effect', 200, 'free', '{"effect":"confetti"}', 80),
 -- subscription-exclusive (not sold for XP; available while subscribed)
 ('accent-aurum',  'Aurum accent',  'Gold-exclusive accent theme.',     'accent', 0, 'gold',    '{"accent":"aurum","swatch":["#facc15","#ca8a04"]}', 90),
 ('bg-prism',      'Prism background','Diamond-exclusive background.',  'background', 0, 'diamond', '{"bg":"prism"}', 91),
 ('frame-diamond', 'Diamond frame', 'Diamond-exclusive animated frame.', 'frame', 0, 'diamond', '{"ring":"linear-gradient(135deg,#a5f3fc,#c4b5fd,#f9a8d4)","animated":true}', 92)
on conflict (id) do nothing;

insert into challenges (slug, name, description, metric, metric_param, target, duration_days, difficulty, xp_reward, tier_required) values
 ('7-day-discipline',   '7-Day Discipline Challenge', 'Hit your daily task goal on 7 days within the next 7 days.',       'goal_days',       null,     7, 7,  'hard',   200, 'free'),
 ('30-day-reading',     '30-Day Reading Challenge',   'Complete at least one task in a "Reading" category on 30 days.',   'category_days',   'Reading', 30, 30, 'hard',   400, 'free'),
 ('no-procrastination-weekend', 'No Procrastination Weekend', 'Complete 5 tasks across Saturday and Sunday this week.', 'weekend_tasks', null,  5, 7,  'medium', 120, 'free'),
 ('daily-study',        'Daily Study Challenge',      'Complete a task in a "Study" category every day for 7 days.',      'category_days',   'Study',   7, 7,  'medium', 150, 'free'),
 ('20-tasks-week',      '20 Tasks This Week',         'Complete 20 tasks within 7 days.',                                 'tasks_completed', null,     20, 7, 'medium', 180, 'free'),
 ('7-days-consistency', '7 Days of Consistency',      'Be active (complete a task or a focus session) 7 days in a row.',  'active_days',     null,     7, 7,  'easy',   100, 'free'),
 ('deep-focus-week',    'Deep Focus Week',            'Log 10 hours of focus sessions in 7 days. Silver and above.',      'focus_minutes',   null,   600, 7,  'hard',   250, 'silver'),
 ('marathon-month',     'Marathon Month',             'Complete 100 tasks in 30 days. Diamond premium challenge.',        'tasks_completed', null,   100, 30, 'hard',   500, 'diamond')
on conflict (slug) do nothing;
