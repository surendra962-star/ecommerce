-- PostgreSQL full-text search for the catalogue.

alter table products
  add column if not exists search_vector tsvector;

update products
set search_vector =
  setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
  setweight(to_tsvector('english', coalesce(description, '')), 'B') ||
  setweight(to_tsvector('english', coalesce(seo_title, '')), 'C');

create index if not exists idx_products_search_vector
  on products using gin(search_vector);

create or replace function products_search_vector_refresh()
returns trigger language plpgsql as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english', coalesce(new.name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(new.description, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(new.seo_title, '')), 'C');
  return new;
end;
$$;

drop trigger if exists trg_products_search_vector on products;
create trigger trg_products_search_vector
before insert or update of name, description, seo_title
on products
for each row execute function products_search_vector_refresh();

create index if not exists idx_variant_price_currency
  on product_variants(currency, price_minor);
create index if not exists idx_variant_stock
  on product_variants(stock_quantity);
