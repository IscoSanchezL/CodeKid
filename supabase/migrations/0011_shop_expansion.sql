-- Tienda ampliada (Avatar Lab): nuevas ranuras (traje, mochila, objeto de mano, mascota, efecto), rareza «legendario» y 61 artículos nuevos.
-- Solo AÑADE: no cambia precios, inventario, monedas ni artículos existentes. El inventario se conserva tal cual.

alter table public.shop_items drop constraint shop_items_slot_check;
alter table public.shop_items add constraint shop_items_slot_check
  check (slot in ('color', 'hat', 'glasses', 'neck', 'suit', 'pack', 'gear', 'pet', 'fx'));
alter table public.shop_items drop constraint shop_items_rarity_check;
alter table public.shop_items add constraint shop_items_rarity_check
  check (rarity in ('comun', 'raro', 'epico', 'legendario'));

insert into public.shop_items (id, slot, name, rarity, price, sort) values
  ('color-teal', 'color', 'Turquesa', 'comun', 60, 30),
  ('color-lime', 'color', 'Lima', 'comun', 60, 31),
  ('color-coral', 'color', 'Coral', 'comun', 60, 32),
  ('color-navy', 'color', 'Azul noche', 'comun', 80, 33),
  ('color-graphite', 'color', 'Grafito', 'raro', 120, 34),
  ('color-silver', 'color', 'Plata', 'raro', 140, 35),
  ('color-galaxy', 'color', 'Galaxia', 'epico', 300, 36),
  ('hat-beanie', 'hat', 'Gorro de lana', 'comun', 40, 37),
  ('hat-party', 'hat', 'Gorro de fiesta', 'comun', 40, 38),
  ('hat-bear', 'hat', 'Orejas de oso', 'comun', 50, 39),
  ('hat-cat', 'hat', 'Orejas de gato', 'comun', 50, 40),
  ('hat-straw', 'hat', 'Sombrero de paja', 'comun', 50, 41),
  ('hat-bunny', 'hat', 'Orejas de conejo', 'comun', 60, 42),
  ('hat-santa', 'hat', 'Gorro navideño', 'raro', 90, 43),
  ('hat-propeller', 'hat', 'Gorro de hélice', 'raro', 110, 44),
  ('hat-viking', 'hat', 'Casco vikingo', 'raro', 130, 45),
  ('hat-knight', 'hat', 'Casco de caballero', 'epico', 220, 46),
  ('hat-halo', 'hat', 'Aureola', 'epico', 260, 47),
  ('gl-3d', 'glasses', 'Gafas 3D', 'comun', 50, 48),
  ('gl-hex', 'glasses', 'Gafas hexagonales', 'comun', 60, 49),
  ('gl-cat', 'glasses', 'Gafas de gato', 'comun', 70, 50),
  ('gl-goggles', 'glasses', 'Gafas de aviador', 'raro', 100, 51),
  ('gl-pixel', 'glasses', 'Gafas pixeladas', 'raro', 130, 52),
  ('gl-visor', 'glasses', 'Visor del futuro', 'epico', 200, 53),
  ('neck-tie', 'neck', 'Corbata', 'comun', 40, 54),
  ('neck-bandana', 'neck', 'Pañuelo', 'comun', 40, 55),
  ('neck-bell', 'neck', 'Cascabel', 'comun', 50, 56),
  ('neck-lei', 'neck', 'Collar de flores', 'comun', 60, 57),
  ('neck-pearls', 'neck', 'Perlas', 'raro', 100, 58),
  ('neck-chain', 'neck', 'Cadena dorada', 'raro', 140, 59),
  ('neck-starscarf', 'neck', 'Bufanda de estrellas', 'epico', 200, 60),
  ('suit-inventor', 'suit', 'Traje de inventor', 'epico', 300, 61),
  ('suit-astro', 'suit', 'Traje de astronauta', 'epico', 320, 62),
  ('suit-ninja', 'suit', 'Traje de ninja', 'epico', 320, 63),
  ('suit-hero', 'suit', 'Traje de héroe', 'legendario', 480, 64),
  ('suit-wizard', 'suit', 'Túnica de mago', 'legendario', 480, 65),
  ('pack-school', 'pack', 'Mochila escolar', 'comun', 70, 66),
  ('pack-explorer', 'pack', 'Mochila de explorador', 'comun', 90, 67),
  ('pack-jet', 'pack', 'Jetpack', 'raro', 180, 68),
  ('pack-butterfly', 'pack', 'Alas de mariposa', 'epico', 260, 69),
  ('pack-dragon', 'pack', 'Alas de dragón', 'legendario', 450, 70),
  ('gear-flag', 'gear', 'Bandera', 'comun', 40, 71),
  ('gear-balloon', 'gear', 'Globo', 'comun', 40, 72),
  ('gear-headphones', 'gear', 'Auriculares', 'comun', 80, 73),
  ('gear-lantern', 'gear', 'Farol mágico', 'raro', 100, 74),
  ('gear-wand', 'gear', 'Varita estelar', 'raro', 140, 75),
  ('gear-sword', 'gear', 'Espada de luz', 'epico', 240, 76),
  ('pet-frog', 'pet', 'Rana astronauta', 'raro', 160, 77),
  ('pet-panda', 'pet', 'Panda astronauta', 'raro', 160, 78),
  ('pet-bee', 'pet', 'Abeja astronauta', 'raro', 160, 79),
  ('pet-flamingo', 'pet', 'Flamenco astronauta', 'raro', 170, 80),
  ('pet-drone', 'pet', 'Dron amigo', 'epico', 220, 81),
  ('pet-star', 'pet', 'Estrellita', 'epico', 240, 82),
  ('pet-cloud', 'pet', 'Nubecita', 'epico', 250, 83),
  ('fx-sparkle', 'fx', 'Destellos', 'comun', 80, 84),
  ('fx-hearts', 'fx', 'Corazones flotantes', 'raro', 120, 85),
  ('fx-bubbles', 'fx', 'Burbujas', 'raro', 120, 86),
  ('fx-snow', 'fx', 'Nieve', 'raro', 140, 87),
  ('fx-notes', 'fx', 'Notas musicales', 'raro', 150, 88),
  ('fx-flame', 'fx', 'Llamas', 'epico', 230, 89),
  ('fx-rainbow', 'fx', 'Arcoíris orbital', 'legendario', 400, 90)
on conflict (id) do nothing;

-- Equipar: las ranuras nuevas guardan el id completo del artículo en profiles.avatar (clave = nombre de la ranura).
create or replace function public.equip_item(p_slot text, p_item text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  k text;
  it record;
  result jsonb;
begin
  if uid is null then raise exception 'Inicia sesión' using errcode = '28000'; end if;
  k := case p_slot when 'color' then 'variant' when 'hat' then 'hat' when 'glasses' then 'glasses' when 'neck' then 'neck'
                   when 'suit' then 'suit' when 'pack' then 'pack' when 'gear' then 'gear' when 'pet' then 'pet' when 'fx' then 'fx' end;
  if k is null then raise exception 'Ranura no válida' using errcode = '22023'; end if;

  if p_item is null then
    update profiles set avatar = avatar - k where id = uid returning avatar into result;
    return result;
  end if;

  select * into it from shop_items where id = p_item and slot = p_slot;
  if not found then raise exception 'Artículo no válido' using errcode = 'P0002'; end if;
  if it.price > 0 and not exists (select 1 from inventory where student_id = uid and item_id = p_item) then
    raise exception 'Todavía no lo tienes' using errcode = '42501';
  end if;

  update profiles
    set avatar = avatar || jsonb_build_object(k, case when p_slot = 'color' then substr(p_item, 7) else p_item end)
    where id = uid returning avatar into result;
  return result;
end $$;
