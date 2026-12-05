-- 012: store copy and swatches for the Warm Dawn palette (ember is now the default accent).
-- Text and swatch updates only; no rows removed. Idempotent.
-- Revert: set the three descriptions and the sunset preview back to the values in 003_catalog.sql.
update store_items set description = 'A clean violet ring around your avatar.' where id = 'frame-violet';
update store_items set description = 'Swap the ember accent for a fresh green.' where id = 'accent-emerald';
update store_items set description = 'Deep coral-red accent, redder than the default ember.',
  preview = jsonb_set(preview, '{swatch}', '["#f6927a","#d94a35"]'::jsonb) where id = 'accent-sunset';
