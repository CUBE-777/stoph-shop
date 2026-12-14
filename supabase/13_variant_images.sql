-- Stoph Shop — 13: product photos can belong to one colour.
-- BACKWARD COMPATIBLE: adds ONE nullable column + an index. Existing rows keep color = NULL ("general photo, shown for every colour").
-- The value is the colour key used by product_variants.color (trimmed, lower-case), e.g. '#14213d'.
-- Row-level policies on product_images already cover every column, so no policy change is needed.
-- NOT executed in the build environment (no PostgreSQL there) — run it on a dev project first.
begin;

alter table public.product_images
  add column if not exists color text check (color is null or char_length(btrim(color)) between 1 and 40);

create index if not exists product_images_color_idx on public.product_images (product_id, color);

commit;
