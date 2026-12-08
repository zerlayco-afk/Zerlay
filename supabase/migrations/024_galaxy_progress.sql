-- Galaxy Rewards step 6: daily challenges and new achievements. Additive only.
-- Collectibles reuse galaxy_inventory (source = 'collectible', ref_key = 'collect:<item>').

-- One row per finished daily challenge. The picks per day come from code (lib/game/daily.ts).
create table if not exists daily_challenges_done (
  user_id      uuid not null references users(id) on delete cascade,
  day          date not null,
  challenge_id text not null check (challenge_id ~ '^[a-z0-9-]{2,40}$'),
  xp_tx_id     bigint references xp_transactions(id) on delete set null,
  created_at   timestamptz not null default now(),
  primary key (user_id, day, challenge_id)
);
alter table daily_challenges_done enable row level security;

insert into achievements (id, name, description, icon, criteria, xp_reward, tier_required, sort) values
 ('galaxy-first',   'First Galaxy',       'Unlock your first galaxy.',                         'Sparkles',      '{"type":"galaxies","count":1}',      50, 'free', 30),
 ('galaxy-tycoon',  'Galaxy Tycoon',      'Unlock all four galaxies.',                         'Crown',         '{"type":"galaxies","count":4}',     200, 'free', 31),
 ('collector-10',   'Collector',          'Collect 10 different galaxy objects.',              'Star',          '{"type":"items","count":10}',        40, 'free', 32),
 ('collector-25',   'Curator',            'Collect 25 different galaxy objects.',              'Award',         '{"type":"items","count":25}',       100, 'free', 33),
 ('collector-40',   'Keeper of Stars',    'Collect 40 different galaxy objects.',              'Trophy',        '{"type":"items","count":40}',       250, 'free', 34),
 ('legendary-first','Legend',             'Own a Legendary galaxy object.',                    'Gem',           '{"type":"legendary","count":1}',    100, 'free', 35),
 ('study-10h',      '10 Study Hours',     'Log 10 verified hours of focused study.',           'Hourglass',     '{"type":"study_hours","count":10}',  30, 'free', 36),
 ('study-150h',     '150 Study Hours',    'Log 150 verified hours of focused study.',          'Brain',         '{"type":"study_hours","count":150}',250, 'free', 37),
 ('tests-7days',    'Test Week',          'Take a practice test 7 days in a row.',             'CalendarCheck', '{"type":"test_days","count":7}',     50, 'free', 38),
 ('tests-30days',   'Test Month',         'Take a practice test 30 days in a row.',            'Medal',         '{"type":"test_days","count":30}',   150, 'free', 39),
 ('daily-10',       'Challenge Accepted', 'Finish 10 daily challenges.',                       'Shield',        '{"type":"daily_challenges","count":10}', 50, 'free', 40)
on conflict (id) do nothing;
