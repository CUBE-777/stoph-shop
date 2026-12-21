-- Stoph Shop — 18: per-product size guide.
-- Run AFTER 17. BACKWARD COMPATIBLE: adds ONE nullable column; existing products keep NULL (= no size guide).
-- Shape: { "enabled": bool, "image": "<product id>/guide-<uuid>.webp" | null,
--          "sizes": [ { "name": "M", "height": [165,175], "weight": [60,70], "chest": [..], "waist": [..], "hips": [..] } ] }
-- The existing row-level policies on products cover every column, and the diagram lives in the existing
-- product-images bucket, so there is no policy, role or storage change.
begin;

alter table public.products
  add column if not exists size_guide jsonb
  check (size_guide is null or (jsonb_typeof(size_guide) = 'object' and char_length(size_guide::text) <= 20000));

commit;
