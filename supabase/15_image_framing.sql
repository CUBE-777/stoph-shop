-- Stoph Shop — 15: per-photo framing (where the photo sits inside its frame + zoom).
-- BACKWARD COMPATIBLE: adds three columns with defaults. Existing rows become 50 / 50 / 1 = centred, no zoom (what `object-fit: cover` does by default).
--   focus_x, focus_y : 0..100 (%)  the part of the photo kept in view when the frame is narrower than the photo (0 = left/top, 100 = right/bottom)
--   zoom             : 1..4        1 = just fills the frame, larger = enlarged around the focus point
-- Row-level policies on product_images already cover every column, so no policy change is needed.
-- RUN THIS BEFORE deploying the new front-end: the shop now reads these columns.
begin;

alter table public.product_images
  add column if not exists focus_x numeric(5,2) not null default 50 check (focus_x between 0 and 100),
  add column if not exists focus_y numeric(5,2) not null default 50 check (focus_y between 0 and 100),
  add column if not exists zoom    numeric(4,2) not null default 1  check (zoom between 1 and 4);

commit;
