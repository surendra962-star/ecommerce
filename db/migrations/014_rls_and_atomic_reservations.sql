-- Phase 16: Production-grade Row-Level Security (RLS) & Atomic Stock Reservation RPC

-- Ensure RLS is enabled on critical customer and transaction tables
alter table if exists carts enable row level security;
alter table if exists cart_items enable row level security;
alter table if exists orders enable row level security;
alter table if exists order_items enable row level security;
alter table if exists wishlists enable row level security;
alter table if exists wishlist_items enable row level security;
alter table if exists stock_reservations enable row level security;
alter table if exists stock_movements enable row level security;
alter table if exists customer_profiles enable row level security;
alter table if exists customer_addresses enable row level security;
alter table if exists staff_members enable row level security;
alter table if exists admin_audit_events enable row level security;

-- 1. Cart policies: Allow guest access via opaque_token and authenticated customer access
drop policy if exists "Carts access policy" on carts;
create policy "Carts access policy" on carts
  for all
  using (auth.uid() is not null and customer_id = auth.uid())
  with check (auth.uid() is not null and customer_id = auth.uid());

drop policy if exists "Cart items access policy" on cart_items;
create policy "Cart items access policy" on cart_items
  for all
  using (
    exists (
      select 1 from carts
      where carts.id = cart_items.cart_id
      and (
        auth.uid() is not null
        and carts.customer_id = auth.uid()
      )
    )
  );

-- 2. Order policies: Order ownership enforcement
drop policy if exists "Orders customer read policy" on orders;
create policy "Orders customer read policy" on orders
  for select
  using (
    (auth.uid() is not null and customer_id = auth.uid())
  );

-- 3. Wishlist policies
drop policy if exists "Wishlists access policy" on wishlists;
create policy "Wishlists access policy" on wishlists
  for all
  using (auth.uid() is not null and customer_id = auth.uid())
  with check (auth.uid() is not null and customer_id = auth.uid());

drop policy if exists "Wishlist items access policy" on wishlist_items;
create policy "Wishlist items access policy" on wishlist_items
  for all
  using (
    exists (
      select 1 from wishlists
      where wishlists.id = wishlist_items.wishlist_id
      and (
        auth.uid() is not null
        and wishlists.customer_id = auth.uid()
      )
    )
  );

-- Customer profile and address ownership
drop policy if exists "Customer profiles owner policy" on customer_profiles;
create policy "Customer profiles owner policy" on customer_profiles
  for all
  using (auth.uid() is not null and customer_id = auth.uid())
  with check (auth.uid() is not null and customer_id = auth.uid());

drop policy if exists "Customer addresses owner policy" on customer_addresses;
create policy "Customer addresses owner policy" on customer_addresses
  for all
  using (auth.uid() is not null and customer_id = auth.uid())
  with check (auth.uid() is not null and customer_id = auth.uid());

-- Staff can read their own staff record. Mutations remain service-role-only.
drop policy if exists "Staff own record policy" on staff_members;
create policy "Staff own record policy" on staff_members
  for select
  using (auth.uid() is not null and customer_id = auth.uid());

-- Audit events are read-only for the assigned staff member.
drop policy if exists "Staff audit read policy" on admin_audit_events;
create policy "Staff audit read policy" on admin_audit_events
  for select
  using (
    auth.uid() is not null
    and exists (
      select 1
      from staff_members
      where staff_members.customer_id = auth.uid()
        and staff_members.active = true
        and staff_members.role = 'owner'
    )
  );

-- 4. Atomic Stock Reservation RPC
-- Prevents overselling under high concurrency by locking the target product variant row
create or replace function reserve_stock_atomic(
  p_variant_id uuid,
  p_quantity integer,
  p_checkout_id uuid,
  p_cart_id uuid default null,
  p_reservation_minutes integer default 15
)
returns table (
  success boolean,
  message text,
  reservation_id uuid,
  available_stock integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current_stock integer;
  v_active_reservations integer;
  v_available integer;
  v_res_id uuid;
  v_expires_at timestamptz;
begin
  if p_quantity <= 0 then
    return query select false, 'Quantity must be greater than zero'::text, null::uuid, 0;
    return;
  end if;

  -- Lock the product_variants row for update to ensure serialized stock checking
  select stock_quantity into v_current_stock
  from product_variants
  where id = p_variant_id
  for update;

  if not found then
    return query select false, 'Product variant not found'::text, null::uuid, 0;
    return;
  end if;

  -- Calculate active non-released and unexpired reservations
  select coalesce(sum(quantity), 0) into v_active_reservations
  from stock_reservations
  where variant_id = p_variant_id
    and released_at is null
    and expires_at > now();

  v_available := greatest(0, v_current_stock - v_active_reservations);

  if v_available < p_quantity then
    return query select false, 'Insufficient stock available'::text, null::uuid, v_available;
    return;
  end if;

  v_expires_at := now() + (p_reservation_minutes || ' minutes')::interval;

  -- Create reservation record
  insert into stock_reservations (variant_id, quantity, cart_id, checkout_id, expires_at)
  values (p_variant_id, p_quantity, p_cart_id, p_checkout_id, v_expires_at)
  returning id into v_res_id;

  -- Record audit stock movement
  insert into stock_movements (variant_id, movement_type, quantity_delta, balance_after, reason)
  values (p_variant_id, 'reservation', -p_quantity, v_available - p_quantity, 'Checkout reservation ' || p_checkout_id::text);

  return query select true, 'Stock reserved successfully'::text, v_res_id, (v_available - p_quantity);
end;
$$;

revoke execute on function reserve_stock_atomic(uuid, integer, uuid, uuid, integer) from public;
revoke execute on function reserve_stock_atomic(uuid, integer, uuid, uuid, integer) from anon;
revoke execute on function reserve_stock_atomic(uuid, integer, uuid, uuid, integer) from authenticated;
grant execute on function reserve_stock_atomic(uuid, integer, uuid, uuid, integer) to service_role;

