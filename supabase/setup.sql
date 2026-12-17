-- SolarManager 002. Run once on a fresh Supabase project as postgres.
begin;
revoke create on schema public from public, anon, authenticated;
create table public.admin_profiles (
 id uuid primary key references auth.users on delete cascade,
 created_at timestamptz not null default now()
);
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.admin_profiles where id=auth.uid())
$$;
create table public.shop_settings (
 id boolean primary key default true check(id),
 name text not null default 'SolarManager', name_ar text not null default '',
 phone text not null default '', email text not null default '', address text not null default '',
 logo text not null default '', color text not null default '#2563eb' check(color ~ '^#[a-fA-F0-9]{6}$'),
 prefix text not null default 'INV' check(prefix ~ '^[A-Za-z0-9_-]{1,16}$'),
 currency text not null default 'USD' check(currency ~ '^[A-Z]{3}$'),
 footer text not null default '', footer_ar text not null default '',
 language text not null default 'en' check(language in ('ar','en')),
 receipt_language text not null default 'en' check(receipt_language in ('ar','en')),
 paper text not null default 'A4' check(paper in ('A4','80mm')),
 minimum numeric(14,3) not null default 3 check(minimum>=0),
 updated_at timestamptz not null default now(), check(trim(name||name_ar)<>'')
);
insert into public.shop_settings default values;
create table public.categories (
 id uuid primary key default gen_random_uuid(), name text unique not null check(trim(name)<>''),
 active boolean not null default true, created_at timestamptz not null default now()
);
create table public.customers (
 id uuid primary key default gen_random_uuid(), name text not null check(trim(name)<>''),
 phone text not null check(trim(phone)<>''), email text, address text, notes text,
 active boolean not null default true, created_at timestamptz not null default now()
);
create table public.products (
 id uuid primary key default gen_random_uuid(), name text not null, name_ar text not null default '',
 sku text unique not null check(trim(sku)<>''), category_id uuid not null references public.categories,
 brand text, model text, description text, specs text, image text, warranty int check(warranty>=0),
 unit text not null check(unit in ('piece','m','kg','l','box')),
 cost numeric(20,8) not null check(cost>=0), price numeric(14,2) not null check(price>=0),
 stock numeric(14,3) not null default 0 check(stock>=0 and (unit not in ('piece','box') or stock=trunc(stock))),
 minimum numeric(14,3) not null check(minimum>=0),
 active boolean not null default true, created_at timestamptz not null default now(),
 check(trim(name||name_ar)<>'')
);
create index product_category on public.products(category_id);
create sequence public.invoice_seq;
create table public.sales (
 id uuid primary key, invoice text unique not null, date date not null,
 created_at timestamptz not null default now(), customer_id uuid references public.customers,
 customer jsonb, shop jsonb not null, subtotal numeric(16,2) not null check(subtotal>=0),
 discount numeric(16,2) not null check(discount between 0 and subtotal),
 total numeric(16,2) generated always as (subtotal-discount) stored,
 cost numeric(18,2) not null check(cost>=0), paid numeric(16,2) not null check(paid between 0 and subtotal-discount),
 tendered numeric(16,2) not null check(tendered>=paid),
 method text not null check(method in ('cash','bank','whish','other')), notes text,
 check(customer_id is not null or paid=subtotal-discount)
);
create index sales_customer on public.sales(customer_id);
create index sales_date on public.sales(date);
create table public.sale_items (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.sales,
 product_id uuid not null references public.products, name text not null, name_ar text not null,
 category text not null, unit text not null, warranty int, qty numeric(14,3) not null check(qty>0),
 price numeric(14,2) not null check(price>=0), unit_cost numeric(20,8) not null check(unit_cost>=0),
 revenue numeric(16,2) not null check(revenue>=0), cost numeric(18,2) not null check(cost>=0),
 position int not null, unique(sale_id,product_id)
);
create index items_product on public.sale_items(product_id);
create table public.sale_returns (
 id uuid primary key, sale_id uuid not null references public.sales,
 kind text not null check(kind in ('cancel','return')), reason text not null check(trim(reason)<>''),
 date date not null default (now() at time zone 'Asia/Beirut')::date,
 created_at timestamptz not null default now()
);
create index returns_sale on public.sale_returns(sale_id);
create unique index cancel_once on public.sale_returns(sale_id) where kind='cancel';
create table public.sale_return_items (
 return_id uuid not null references public.sale_returns, item_id uuid not null references public.sale_items,
 qty numeric(14,3) not null check(qty>0), revenue numeric(16,2) not null check(revenue>=0),
 cost numeric(18,2) not null check(cost>=0), resellable boolean not null,
 primary key(return_id,item_id)
);
create index returns_line on public.sale_return_items(item_id);
create table public.payments (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null references public.sales,
 return_id uuid unique references public.sale_returns,
 amount numeric(16,2) not null check((amount>0 and return_id is null) or (amount<0 and return_id is not null)),
 date date not null, method text not null check(method in ('cash','bank','whish','other')),
 created_at timestamptz not null default now()
);
create index payments_sale on public.payments(sale_id);
create index payments_date on public.payments(date);
create table public.stock_movements (
 id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products,
 kind text not null check(kind in ('initial','purchase','sale','return','adjust','damage','cancel')),
 date date not null, created_at timestamptz not null default clock_timestamp(),
 previous numeric(14,3) not null, qty numeric(14,3) not null check(qty<>0),
 remaining numeric(14,3) not null check(remaining>=0 and previous+qty=remaining),
 cost numeric(20,8) not null check(cost>=0), reference text, notes text
);
create index movements_product on public.stock_movements(product_id,created_at);
create table public.stock_purchases (
 id uuid primary key references public.stock_movements, supplier text, total numeric(18,2) not null check(total>=0)
);
create table public.expenses (
 id uuid primary key, name text not null check(trim(name)<>''), category text not null check(trim(category)<>''),
 amount numeric(16,2) not null check(amount>0), date date not null, notes text,
 active boolean not null default true, created_at timestamptz not null default now()
);
create index expenses_date on public.expenses(date);

-- Internal helper. All writers lock product rows, including reversals.
create schema if not exists shop_private;
revoke all on schema shop_private from public, anon, authenticated;
create table shop_private.schema_versions (
 version integer primary key,
 applied_at timestamptz not null default now()
);
alter table shop_private.schema_versions enable row level security;
revoke all on shop_private.schema_versions from public, anon, authenticated;
create function shop_private.move(pid uuid,k text,q numeric,c numeric,d date,ref text,n text)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare p products; mid uuid;
begin
 select * into strict p from products where id=pid for update;
 if q is null or q=0 or q<>round(q,3) or (p.unit in ('piece','box') and q<>trunc(q)) then raise exception 'quantityError'; end if;
 if p.stock+q<0 then raise exception 'insufficient'; end if;
 update products set stock=p.stock+q,
 cost=case when q>0 then (p.stock*p.cost+q*c)/(p.stock+q) else p.cost end where id=pid;
 insert into stock_movements(product_id,kind,date,previous,qty,remaining,cost,reference,notes)
 values(pid,k,d,p.stock,q,p.stock+q,c,ref,n) returning id into mid;
 return mid;
end $$;

create function public.save_record(kind text, data jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 rid uuid:=nullif(data->>'id','')::uuid; fresh boolean:=rid is null;
 today date:=(now() at time zone 'Asia/Beirut')::date;
 d date:=coalesce((data->>'date')::date,today); q numeric:=(data->>'qty')::numeric;
 c numeric:=(data->>'cost')::numeric; p products; mid uuid;
 enabled boolean:=coalesce((data->>'active')::boolean,true);
begin
 if not is_admin() then raise exception 'unauthorized'; end if;
 if exists(select from jsonb_each_text(data) f where f.key in ('cost','price','new_price','qty','amount','minimum') and f.value ~* '^(nan|[-+]?inf(inity)?)$') then raise exception 'invalid'; end if;
 if d>today or not isfinite(d) then raise exception 'invalidDate'; end if;
 if fresh then rid:=gen_random_uuid(); end if;
 case kind
 when 'settings' then
 update shop_settings set name=data->>'name',name_ar=data->>'name_ar',phone=data->>'phone',email=data->>'email',
 address=data->>'address',logo=data->>'logo',color=data->>'color',prefix=data->>'prefix',
 currency=data->>'currency',footer=data->>'footer',footer_ar=data->>'footer_ar',language=data->>'language',
 receipt_language=data->>'receipt_language',paper=data->>'paper',minimum=(data->>'minimum')::numeric,updated_at=now() where id is true;
 if not found then raise exception 'setup'; end if;
 when 'category' then
 if fresh then insert into categories(id,name) values(rid,data->>'name');
 else update categories set name=data->>'name',active=enabled where id=rid; end if;
 when 'customer' then
 if fresh then insert into customers(id,name,phone) values(rid,data->>'name',data->>'phone'); end if;
 update customers set name=data->>'name',phone=data->>'phone',email=data->>'email',address=data->>'address',notes=data->>'notes',active=enabled where id=rid;
 when 'expense' then
 if fresh then insert into expenses(id,name,category,date,amount) values(rid,data->>'name',data->>'category',d,(data->>'amount')::numeric); end if;
 update expenses set name=data->>'name',category=data->>'category',date=d,amount=(data->>'amount')::numeric,notes=data->>'notes',active=enabled where id=rid;
 when 'product' then
 if fresh then
 insert into products(id,name,name_ar,sku,category_id,unit,cost,price,minimum)
 values(rid,data->>'name',coalesce(data->>'name_ar',''),coalesce(nullif(trim(data->>'sku'),''),'P-'||upper(left(rid::text,8))),
 (data->>'category_id')::uuid,data->>'unit',c,(data->>'price')::numeric,(data->>'minimum')::numeric);
 if q<0 then raise exception 'quantityError'; end if;
 if q>0 then perform shop_private.move(rid,'initial',q,c,today,null,null); end if;
 else
 select * into strict p from products where id=rid for update;
 if p.unit<>data->>'unit' and exists(select 1 from stock_movements where product_id=rid) then raise exception 'unitLocked'; end if;
 update products set name=data->>'name',name_ar=data->>'name_ar',sku=coalesce(nullif(trim(data->>'sku'),''),sku),
 category_id=(data->>'category_id')::uuid,unit=data->>'unit',price=(data->>'price')::numeric,
 minimum=(data->>'minimum')::numeric where id=rid;
 end if;
 update products set brand=data->>'brand',model=data->>'model',description=data->>'description',specs=data->>'specs',
 image=data->>'image',warranty=nullif(data->>'warranty','')::int,active=enabled where id=rid;
 when 'purchase','adjust','damage' then
 rid:=(data->>'product_id')::uuid;
 select * into strict p from products where id=rid for update;
 if kind='purchase' then
 if q<=0 or c is null or c<0 or c<>round(c,8) or not p.active then raise exception 'quantityError'; end if;
 if nullif(data->>'new_price','') is not null then update products set price=(data->>'new_price')::numeric where id=rid; end if;
 else
 if coalesce(trim(data->>'notes'),'')='' then raise exception 'required'; end if;
 c:=p.cost;
 if kind='damage' then q:=-abs(q); end if;
 end if;
 mid:=shop_private.move(rid,kind,q,c,d,data->>'reference',data->>'notes');
 if kind='purchase' then insert into stock_purchases values(mid,data->>'supplier',round(q*c,2)); end if;
 else raise exception 'invalid';
 end case;
 return rid;
end $$;

create function public.complete_sale(data jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 sid uuid:=(data->>'id')::uuid; cid uuid:=nullif(data->>'customer_id','')::uuid;
 d date:=(data->>'date')::date; shop shop_settings; buyer customers; p products; rowdata jsonb;
 q numeric; price_each numeric; line numeric; net numeric; running numeric:=0; assigned numeric:=0;
 sub numeric:=0; costs numeric:=0; disc numeric:=(data->>'discount')::numeric; paid_in numeric:=(data->>'paid')::numeric;
 cash_in numeric; inv text; pos int:=0;
begin
 if not is_admin() then raise exception 'unauthorized'; end if;
 perform pg_advisory_xact_lock(hashtextextended(sid::text,0));
 if exists(select from sales where id=sid) then return sid; end if;
 if d is null or not isfinite(d) or d>(now() at time zone 'Asia/Beirut')::date then raise exception 'invalidDate'; end if;
 if coalesce(jsonb_array_length(data->'items'),0)=0 then raise exception 'emptyCart'; end if;
 select * into strict shop from shop_settings;
 if cid is not null then select * into strict buyer from customers where id=cid and active for share; end if;
 -- Acquire locks in a consistent order across carts.
 perform 1 from products where id in (select (value->>'product_id')::uuid from jsonb_array_elements(data->'items')) order by id for update;
 for rowdata in select value from jsonb_array_elements(data->'items') loop
 select * into strict p from products where id=(rowdata->>'product_id')::uuid and active;
 q:=(rowdata->>'qty')::numeric; price_each:=(rowdata->>'price')::numeric;
 if q is null or q<=0 or q>p.stock then raise exception 'insufficient'; end if;
 if price_each is null or price_each='NaN'::numeric or price_each<0 or price_each<>round(price_each,2) then raise exception 'invalid'; end if;
 sub:=sub+round(q*price_each,2); costs:=costs+round(q*p.cost,2);
 end loop;
 if disc<0 or disc<>round(disc,2) then raise exception 'discountError'; end if;
 if data->>'discount_type'='percent' then
 if disc>100 then raise exception 'discountError'; end if;
 disc:=round(sub*disc/100,2);
 end if;
 if disc is null or disc<0 or disc>sub or disc<>round(disc,2) then raise exception 'discountError'; end if;
 if paid_in is null or paid_in='NaN'::numeric or paid_in<0 or paid_in<>round(paid_in,2) then raise exception 'paymentError'; end if;
 if cid is null and paid_in<sub-disc then raise exception 'customerRequired'; end if;
 cash_in:=least(paid_in,sub-disc);
 inv:=shop.prefix||'-'||to_char(d,'YYYY')||'-'||(select lpad(n,greatest(6,length(n)),'0') from (select nextval('invoice_seq')::text n) counter);
 insert into sales(id,invoice,date,customer_id,customer,shop,subtotal,discount,cost,paid,tendered,method,notes)
 values(sid,inv,d,cid,case when cid is not null then jsonb_build_object('name',buyer.name,'phone',buyer.phone) end,
 to_jsonb(shop),sub,disc,costs,cash_in,paid_in,data->>'method',data->>'notes');
 for rowdata in select value from jsonb_array_elements(data->'items') loop
 select * into strict p from products where id=(rowdata->>'product_id')::uuid;
 q:=(rowdata->>'qty')::numeric; price_each:=(rowdata->>'price')::numeric;
 line:=round(q*price_each,2); running:=running+line;
 net:=case when sub=0 then 0 else round(running*(sub-disc)/sub,2)-assigned end;
 assigned:=assigned+net; pos:=pos+1;
 if (price_each<p.cost or net<round(p.cost*q,2)) and (data->>'confirmed')::boolean is not true then raise exception 'belowCost'; end if;
 insert into sale_items(sale_id,product_id,name,name_ar,category,unit,warranty,qty,price,unit_cost,revenue,cost,position)
 values(sid,p.id,p.name,p.name_ar,(select name from categories where id=p.category_id),p.unit,p.warranty,q,price_each,p.cost,net,round(q*p.cost,2),pos);
 perform shop_private.move(p.id,'sale',-q,p.cost,d,inv,null);
 end loop;
 if cash_in>0 then insert into payments(sale_id,amount,date,method) values(sid,cash_in,d,data->>'method'); end if;
 return sid;
end $$;

create function public.correct_sale(kind text,data jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare
 rid uuid:=(data->>'id')::uuid; sid uuid:=(data->>'sale_id')::uuid;
 s sales; i sale_items; prev record; q numeric; credit numeric; reversal numeric; due numeric;
 today date:=(now() at time zone 'Asia/Beirut')::date; d date:=coalesce((data->>'date')::date,today);
 amount_in numeric:=(data->>'amount')::numeric; reason_text text:=data->>'notes'; restock boolean;
begin
 if not is_admin() then raise exception 'unauthorized'; end if;
 select * into strict s from sales where id=sid for update;
 if exists(select from payments where id=rid) or exists(select from sale_returns where id=rid) then return sid; end if;
 if exists(select from sale_returns where sale_id=sid and sale_returns.kind='cancel') then raise exception 'closed'; end if;
 select s.total-coalesce((select sum(amount) from payments where sale_id=sid),0)
 -coalesce((select sum(ri.revenue) from sale_return_items ri join sale_returns r on r.id=ri.return_id where r.sale_id=sid),0) into due;
 if kind='payment' then
 if not isfinite(d) or d<s.date or d>today then raise exception 'invalidDate'; end if;
 if amount_in is null or amount_in<=0 or amount_in>due or amount_in<>round(amount_in,2) then raise exception 'paymentError'; end if;
 insert into payments(id,sale_id,amount,date,method) values(rid,sid,amount_in,d,data->>'method');
 return sid;
 end if;
 if kind='cancel' and (data->>'confirmed')::boolean is not true then raise exception 'required'; end if;
 if kind not in ('return','cancel') or coalesce(trim(reason_text),'')='' then raise exception 'required'; end if;
 insert into sale_returns(id,sale_id,kind,reason) values(rid,sid,kind,reason_text);
 for i in select * from sale_items where sale_id=sid order by product_id loop
 if kind='return' and i.id is distinct from (data->>'item_id')::uuid then continue; end if;
 select coalesce(sum(qty),0) qty,coalesce(sum(revenue),0) revenue,coalesce(sum(cost),0) cost into prev from sale_return_items where item_id=i.id;
 if i.qty=prev.qty then continue; end if;
 q:=case when kind='cancel' then i.qty-prev.qty else (data->>'qty')::numeric end;
 if q is null or q<=0 or q+prev.qty>i.qty or q<>round(q,3) or (i.unit in ('piece','box') and q<>trunc(q)) then raise exception 'quantityError'; end if;
 credit:=round(i.revenue*(q+prev.qty)/i.qty,2)-prev.revenue;
 reversal:=round(i.cost*(q+prev.qty)/i.qty,2)-prev.cost;
 restock:=kind='cancel' or coalesce((data->>'resellable')::boolean,true);
 insert into sale_return_items values(rid,i.id,q,credit,reversal,restock);
 perform shop_private.move(i.product_id,kind,q,i.unit_cost,today,s.invoice,reason_text);
 if not restock then
 -- Remove the returned damaged unit at original cost, preserving remaining stock valuation.
 update products set cost=case when stock>q then greatest(0,(cost*stock-q*i.unit_cost)/(stock-q)) else cost end where id=i.product_id;
 perform shop_private.move(i.product_id,'damage',-q,i.unit_cost,today,s.invoice,reason_text);
 end if;
 due:=due-credit;
 end loop;
 if not exists(select from sale_return_items where return_id=rid) then raise exception 'closed'; end if;
 if due<0 then
 if (data->>'refund')::boolean is not true then raise exception 'refundConfirm'; end if;
 insert into payments(sale_id,return_id,amount,date,method) values(sid,rid,due,today,data->>'method');
 end if;
 return sid;
end $$;

-- One consistent read for a small shop, without PostgREST row truncation.
create function public.shop_data() returns jsonb language sql stable security invoker set search_path=public,pg_temp as $$
 select case when is_admin() then jsonb_build_object(
 'settings',(select to_jsonb(s) from shop_settings s),
 'products',coalesce((select jsonb_agg(t order by created_at desc) from products t),'[]'),
 'categories',coalesce((select jsonb_agg(t order by created_at desc) from categories t),'[]'),
 'customers',coalesce((select jsonb_agg(t order by created_at desc) from customers t),'[]'),
 'sales',coalesce((select jsonb_agg(t order by created_at desc) from sales t),'[]'),
 'sale_items',coalesce((select jsonb_agg(t order by position) from sale_items t),'[]'),
 'payments',coalesce((select jsonb_agg(t order by created_at desc) from payments t),'[]'),
 'sale_returns',coalesce((select jsonb_agg(t order by created_at desc) from sale_returns t),'[]'),
 'sale_return_items',coalesce((select jsonb_agg(t) from sale_return_items t),'[]'),
 'stock_movements',coalesce((select jsonb_agg(t order by created_at desc) from stock_movements t),'[]'),
 'stock_purchases',coalesce((select jsonb_agg(t) from stock_purchases t),'[]'),
 'expenses',coalesce((select jsonb_agg(t order by created_at desc) from expenses t),'[]')
 ) end
$$;
grant usage on schema public to authenticated;
do $$
declare tbl text;
begin
 foreach tbl in array array['admin_profiles','shop_settings','products','categories','customers','sales','sale_items','payments','sale_returns','sale_return_items','stock_movements','stock_purchases','expenses'] loop
 execute format('alter table public.%I enable row level security',tbl);
 execute format('revoke all on table public.%I from public, anon, authenticated',tbl);
 execute format('grant select on table public.%I to authenticated',tbl);
 execute format('create policy shop_admin_read on public.%I for select to authenticated using ((select public.is_admin()))',tbl);
 end loop;
end $$;
revoke all on sequence public.invoice_seq from public,anon,authenticated;
revoke all on all functions in schema shop_private from public,anon,authenticated;
revoke all on function public.is_admin(),public.save_record(text,jsonb),public.complete_sale(jsonb),public.correct_sale(text,jsonb),public.shop_data() from public,anon,authenticated;
grant execute on function public.is_admin(),public.save_record(text,jsonb),public.complete_sale(jsonb),public.correct_sale(text,jsonb),public.shop_data() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('shop-images','shop-images',false,2097152,array['image/webp','image/jpeg','image/png']);
grant select,insert on storage.objects to authenticated;
create policy shop_image_read on storage.objects for select to authenticated
 using(bucket_id='shop-images' and (select public.is_admin()));
create policy shop_image_write on storage.objects for insert to authenticated
 with check(bucket_id='shop-images' and (select public.is_admin()));
insert into shop_private.schema_versions(version) values(1),(2);
commit;
