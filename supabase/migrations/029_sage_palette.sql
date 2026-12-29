-- Sage + Cream becomes the default colour palette.
-- Everyone still on the previous default (momentum) moves to sage; they can switch back in Settings.
-- Reversible: supabase/rollback/029_sage_palette.down.sql
alter table users alter column palette set default 'sage';
update users set palette = 'sage' where palette = 'momentum';
