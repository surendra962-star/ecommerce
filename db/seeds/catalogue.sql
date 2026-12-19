-- Labelled demo catalogue for development only.
-- Do not import this into production unless the demo products are approved.

insert into collections (name, slug, description, image_path, publication_status)
values
  ('The Kitchen', 'kitchen', 'Quiet tools for daily preparation.', '/store/kitchen.svg', 'published'),
  ('Everyday Carry', 'carry', 'Useful companions for work and travel.', '/store/carry.svg', 'published'),
  ('Quiet Linen', 'linen', 'Natural textiles for unhurried spaces.', '/store/linen.svg', 'published')
on conflict (slug) do nothing;

-- Product rows are deliberately illustrative and should be replaced or
-- reviewed before production publication.
