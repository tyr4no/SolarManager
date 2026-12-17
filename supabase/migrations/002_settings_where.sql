-- Upgrade an existing SolarManager 001 project in Supabase SQL Editor.
-- Only replace the write function. Existing records, policies and grants stay in place.
begin;
create or replace function public.save_record(kind text, data jsonb) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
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

insert into shop_private.schema_versions(version) values(2) on conflict (version) do nothing;
commit;