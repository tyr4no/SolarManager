-- Optional. Run once on a fresh demo installation with an authorized owner.
begin;
do $$
declare cat uuid[]; prod uuid[]; cust uuid[]; k int; d date:=(now() at time zone 'Asia/Beirut')::date;
begin
 if exists(select from products) then raise exception 'Demo requires an empty catalog'; end if;
 perform set_config('request.jwt.claim.sub',(select id::text from admin_profiles limit 1),true);
 cat[1]:=save_record('category','{"name":"Lithium Batteries"}');
 cat[2]:=save_record('category','{"name":"Solar Panels"}');
 cat[3]:=save_record('category','{"name":"Inverters"}');
 cat[4]:=save_record('category','{"name":"Cables"}');
 cat[5]:=save_record('category','{"name":"Mounting Equipment"}');
 cat[6]:=save_record('category','{"name":"Electrical Accessories"}');
 cat[7]:=save_record('category','{"name":"Other"}');
 prod[1]:=save_record('product','{"name":"Lithium Battery 5 kWh","brand":"Helio","model":"S-180","sku":"DEMO-100","unit":"piece","minimum":3,"warranty":24,"cost":700,"price":900}'::jsonb||jsonb_build_object('category_id',cat[1]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[1],'date',d-12,'cost',700,'qty',20,'supplier','Sun Warehouse'));
 prod[2]:=save_record('product','{"name":"Lithium Battery 6.5 kWh","brand":"Solvia","model":"S-181","sku":"DEMO-101","unit":"piece","minimum":3,"warranty":24,"cost":830,"price":999}'::jsonb||jsonb_build_object('category_id',cat[1]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[2],'date',d-12,'cost',830,'qty',20,'supplier','Sun Warehouse'));
 prod[3]:=save_record('product','{"name":"Lithium Battery 10 kWh","brand":"Voltstar","model":"S-182","sku":"DEMO-102","unit":"piece","minimum":3,"warranty":24,"cost":1200,"price":1500}'::jsonb||jsonb_build_object('category_id',cat[1]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[3],'date',d-12,'cost',1200,'qty',20,'supplier','Sun Warehouse'));
 prod[4]:=save_record('product','{"name":"Lithium Battery 15 kWh","brand":"Helio","model":"S-183","sku":"DEMO-103","unit":"piece","minimum":3,"warranty":24,"cost":1800,"price":2150}'::jsonb||jsonb_build_object('category_id',cat[1]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[4],'date',d-12,'cost',1800,'qty',2,'supplier','Sun Warehouse'));
 prod[5]:=save_record('product','{"name":"Solar Panel 550 W","brand":"Solvia","model":"S-184","sku":"DEMO-104","unit":"piece","minimum":3,"warranty":24,"cost":76,"price":95}'::jsonb||jsonb_build_object('category_id',cat[2]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[5],'date',d-12,'cost',76,'qty',20,'supplier','Sun Warehouse'));
 prod[6]:=save_record('product','{"name":"Solar Panel 600 W","brand":"Voltstar","model":"S-185","sku":"DEMO-105","unit":"piece","minimum":3,"warranty":24,"cost":90,"price":110}'::jsonb||jsonb_build_object('category_id',cat[2]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[6],'date',d-12,'cost',90,'qty',20,'supplier','Sun Warehouse'));
 prod[7]:=save_record('product','{"name":"Hybrid Inverter 5 kW","brand":"Helio","model":"S-186","sku":"DEMO-106","unit":"piece","minimum":3,"warranty":24,"cost":420,"price":550}'::jsonb||jsonb_build_object('category_id',cat[3]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[7],'date',d-12,'cost',420,'qty',20,'supplier','Sun Warehouse'));
 prod[8]:=save_record('product','{"name":"Hybrid Inverter 8 kW","brand":"Solvia","model":"S-187","sku":"DEMO-107","unit":"piece","minimum":3,"warranty":24,"cost":690,"price":860}'::jsonb||jsonb_build_object('category_id',cat[3]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[8],'date',d-12,'cost',690,'qty',20,'supplier','Sun Warehouse'));
 prod[9]:=save_record('product','{"name":"Hybrid Inverter 12 kW","brand":"Voltstar","model":"S-188","sku":"DEMO-108","unit":"piece","minimum":3,"warranty":24,"cost":1100,"price":1300}'::jsonb||jsonb_build_object('category_id',cat[3]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[9],'date',d-12,'cost',1100,'qty',2,'supplier','Sun Warehouse'));
 prod[10]:=save_record('product','{"name":"Solar DC Cable 6 mm²","brand":"Helio","model":"S-189","sku":"DEMO-109","unit":"m","minimum":3,"warranty":null,"cost":1,"price":1.5}'::jsonb||jsonb_build_object('category_id',cat[4]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[10],'date',d-12,'cost',1,'qty',250,'supplier','Sun Warehouse'));
 prod[11]:=save_record('product','{"name":"Solar DC Cable 4 mm²","brand":"Solvia","model":"S-190","sku":"DEMO-110","unit":"m","minimum":3,"warranty":null,"cost":0.7,"price":1}'::jsonb||jsonb_build_object('category_id',cat[4]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[11],'date',d-12,'cost',0.7,'qty',250,'supplier','Sun Warehouse'));
 prod[12]:=save_record('product','{"name":"Battery Cable 35 mm²","brand":"Voltstar","model":"S-191","sku":"DEMO-111","unit":"m","minimum":3,"warranty":null,"cost":5,"price":7}'::jsonb||jsonb_build_object('category_id',cat[4]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[12],'date',d-12,'cost',5,'qty',250,'supplier','Sun Warehouse'));
 prod[13]:=save_record('product','{"name":"Panel Rail 2 m","brand":"Helio","model":"S-192","sku":"DEMO-112","unit":"piece","minimum":3,"warranty":null,"cost":10,"price":14}'::jsonb||jsonb_build_object('category_id',cat[5]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[13],'date',d-12,'cost',10,'qty',20,'supplier','Sun Warehouse'));
 prod[14]:=save_record('product','{"name":"End Clamp","brand":"Solvia","model":"S-193","sku":"DEMO-113","unit":"piece","minimum":3,"warranty":null,"cost":0.5,"price":0.9}'::jsonb||jsonb_build_object('category_id',cat[5]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[14],'date',d-12,'cost',0.5,'qty',2,'supplier','Sun Warehouse'));
 prod[15]:=save_record('product','{"name":"Mid Clamp","brand":"Voltstar","model":"S-194","sku":"DEMO-114","unit":"piece","minimum":3,"warranty":null,"cost":0.6,"price":1}'::jsonb||jsonb_build_object('category_id',cat[5]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[15],'date',d-12,'cost',0.6,'qty',20,'supplier','Sun Warehouse'));
 prod[16]:=save_record('product','{"name":"DC Breaker 32 A","brand":"Helio","model":"S-195","sku":"DEMO-115","unit":"piece","minimum":3,"warranty":null,"cost":7,"price":12}'::jsonb||jsonb_build_object('category_id',cat[6]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[16],'date',d-12,'cost',7,'qty',20,'supplier','Sun Warehouse'));
 prod[17]:=save_record('product','{"name":"MC4 Connector Pair","brand":"Solvia","model":"S-196","sku":"DEMO-116","unit":"piece","minimum":3,"warranty":null,"cost":1,"price":2}'::jsonb||jsonb_build_object('category_id',cat[6]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[17],'date',d-12,'cost',1,'qty',20,'supplier','Sun Warehouse'));
 prod[18]:=save_record('product','{"name":"DC Fuse 15 A","brand":"Voltstar","model":"S-197","sku":"DEMO-117","unit":"piece","minimum":3,"warranty":null,"cost":2,"price":4}'::jsonb||jsonb_build_object('category_id',cat[6]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[18],'date',d-12,'cost',2,'qty',20,'supplier','Sun Warehouse'));
 prod[19]:=save_record('product','{"name":"Surge Protector","brand":"Helio","model":"S-198","sku":"DEMO-118","unit":"piece","minimum":3,"warranty":null,"cost":12,"price":19}'::jsonb||jsonb_build_object('category_id',cat[6]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[19],'date',d-12,'cost',12,'qty',2,'supplier','Sun Warehouse'));
 prod[20]:=save_record('product','{"name":"Wi-Fi Logger","brand":"Solvia","model":"S-199","sku":"DEMO-119","unit":"piece","minimum":3,"warranty":null,"cost":24,"price":38}'::jsonb||jsonb_build_object('category_id',cat[7]));
 
 prod[21]:=save_record('product','{"name":"Energy Meter","brand":"Voltstar","model":"S-200","sku":"DEMO-120","unit":"piece","minimum":3,"warranty":null,"cost":37,"price":52}'::jsonb||jsonb_build_object('category_id',cat[7]));
 perform save_record('purchase',jsonb_build_object('product_id',prod[21],'date',d-12,'cost',37,'qty',20,'supplier','Sun Warehouse'));
 cust[1]:=save_record('customer','{"name":"Mira Daher","phone":"+961 00 000 000"}');
 cust[2]:=save_record('customer','{"name":"Omar Sami","phone":"+961 00 000 001"}');
 cust[3]:=save_record('customer','{"name":"ليلى خليل","phone":"+961 00 000 002"}');
 cust[4]:=save_record('customer','{"name":"جاد حنا","phone":"+961 00 000 003"}');
 cust[5]:=save_record('customer','{"name":"Rami Salim","phone":"+961 00 000 004"}');
 for k in 0..9 loop
 perform complete_sale(jsonb_build_object('id',gen_random_uuid(),'customer_id',cust[1+k%5],'date',d-(k%7),'method','cash',
 'discount',0,'paid',case k%3 when 0 then 50 when 1 then 0 else 900 end,'items',
 jsonb_build_array(jsonb_build_object('product_id',prod[case when k%2=0 then 1 else 5 end],'qty',1,'price',case when k%2=0 then 850 else 95 end))));
 end loop;
 perform save_record('expense',jsonb_build_object('name','Delivery','category','transport','amount',35,'date',d));
 perform save_record('expense',jsonb_build_object('name','Office','category','rent','amount',350,'date',d-5));
end $$;
commit;
