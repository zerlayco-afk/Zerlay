-- Silver plan theme collection (subscription-exclusive, not sold for XP)
insert into store_items (id, name, description, category, price_xp, tier_required, preview, sort) values
 ('accent-platinum', 'Platinum accent', 'Silver-exclusive cool silver accent.', 'accent', 0, 'silver', '{"accent":"platinum","swatch":["#cbd5e1","#64748b"]}', 89),
 ('bg-silverline',   'Silverline background', 'Silver-exclusive subtle light streaks.', 'background', 0, 'silver', '{"bg":"aurora"}', 88)
on conflict (id) do nothing;
