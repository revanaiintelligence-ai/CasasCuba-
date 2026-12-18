-- Pruebas de seguridad (RLS) del esquema. Se ejecutan en una base de pruebas con roles estilo Supabase.
-- Cada bloque falla con EXCEPTION si algo no se comporta como se espera.
\set ON_ERROR_STOP 1
\set QUIET 1
delete from public.fotos; delete from public.propiedades; delete from auth.users; delete from public.admins; delete from storage.objects;
alter sequence public.propiedades_ref_seq restart with 1;

insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','admin@t'), ('bbbbbbbb-0000-0000-0000-000000000002','normal@t');
insert into public.admins (user_id) values ('aaaaaaaa-0000-0000-0000-000000000001');

-- Semilla como superusuario (sin RLS): una propiedad por estado
insert into public.propiedades (titulo,tipo,operacion,estado,municipio,provincia,precio,moneda) values
 ('P borrador','casa','venta','borrador','Playa','La Habana',1,'USD'),
 ('P pendiente','casa','venta','pendiente','Playa','La Habana',2,'USD'),
 ('P publicado','casa','venta','publicado','Playa','La Habana',3,'USD'),
 ('P reservado','casa','venta','reservado','Plaza','La Habana',4,'USD'),
 ('P vendido','casa','venta','vendido','Plaza','La Habana',5,'USD'),
 ('P alquilado','casa','alquiler','alquilado','Plaza','La Habana',6,'USD'),
 ('P retirado','casa','venta','retirado','Playa','La Habana',7,'USD');
insert into public.fotos (propiedad_id, path, orden, principal)
  select id, 'x/'||referencia||'.jpg', 0, true from public.propiedades;

-- Referencias automáticas
do $$ begin
  assert (select array_agg(referencia order by referencia) from public.propiedades) = array['CC-0001','CC-0002','CC-0003','CC-0004','CC-0005','CC-0006','CC-0007'], 'referencias CC-000N';
  assert (select count(*) from public.propiedades where publicada_at is not null) = 4, 'publicada_at se fija al publicar';
end $$;

-- ===== VISITANTE ANÓNIMO =====
set role anon;
do $$ declare n int; ok boolean; begin
  select count(*) into n from public.propiedades; assert n = 4, 'anon ve solo 4 (publicado, reservado, vendido, alquilado) y ve '||n;
  assert not exists (select 1 from public.propiedades where estado in ('borrador','pendiente','retirado')), 'anon NO ve borrador/pendiente/retirado';
  select count(*) into n from public.fotos; assert n = 4, 'anon ve solo fotos de propiedades visibles y ve '||n;
  assert (select count(*) from public.representantes) = 2, 'anon ve representantes activos';
  assert (select count(*) from public.config) = 1, 'anon lee config';
  assert (select count(*) from public.ubicaciones_publicas) = 2, 'vista de ubicaciones solo con publicado/reservado';
  assert public.is_admin() = false, 'anon no es admin';
  -- escritura prohibida
  begin insert into public.propiedades (titulo,tipo,operacion) values ('hack','casa','venta'); raise exception 'anon pudo insertar'; exception when insufficient_privilege then null; end;
  begin update public.propiedades set precio = 0; raise exception 'anon pudo actualizar'; exception when insufficient_privilege then null; end;
  begin delete from public.propiedades; raise exception 'anon pudo borrar'; exception when insufficient_privilege then null; end;
  begin insert into public.fotos (propiedad_id,path) select id,'h' from public.propiedades limit 1; raise exception 'anon pudo insertar foto'; exception when insufficient_privilege then null; end;
  begin update public.config set valor = '{}'; raise exception 'anon pudo cambiar config'; exception when insufficient_privilege then null; end;
  begin insert into public.representantes (nombre,whatsapp) values ('x','1'); raise exception 'anon pudo crear representante'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.admins; raise exception 'anon pudo leer admins'; exception when insufficient_privilege then null; end;
  begin insert into storage.objects (bucket_id,name) values ('fotos','hack.jpg'); raise exception 'anon pudo subir foto'; exception when insufficient_privilege or others then
    if sqlerrm like 'anon pudo%' then raise; end if; end;
end $$;
reset role;

-- ===== USUARIO AUTENTICADO QUE NO ES ADMIN =====
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002', false);
set role authenticated;
do $$ declare n int; begin
  assert public.is_admin() = false, 'usuario normal no es admin';
  assert (select count(*) from public.propiedades) = 4, 'usuario normal ve solo lo público';
  begin insert into public.propiedades (titulo,tipo,operacion) values ('hack','casa','venta'); raise exception 'normal pudo insertar'; exception when insufficient_privilege then null; end;
  update public.propiedades set precio = 999999; get diagnostics n = row_count; assert n = 0, 'normal no pudo actualizar ninguna fila (RLS) y actualizó '||n;
  delete from public.propiedades; get diagnostics n = row_count; assert n = 0, 'normal no pudo borrar ninguna fila';
  begin insert into storage.objects (bucket_id,name) values ('fotos','hack.jpg'); raise exception 'normal pudo subir foto'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.admins; raise exception 'normal pudo leer admins'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin assert (select count(*) from public.propiedades where precio = 999999) = 0, 'datos intactos tras intento de usuario normal'; end $$;

-- ===== ADMINISTRADOR =====
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001', false);
set role authenticated;
do $$ declare n int; r text; id1 uuid; begin
  assert public.is_admin() = true, 'admin es admin';
  assert (select count(*) from public.propiedades) = 7, 'admin ve las 7';
  insert into public.propiedades (titulo,tipo,operacion,estado,verificacion) values ('Nueva admin','apartamento','alquiler','borrador',3) returning id, referencia into id1, r;
  assert r ~ '^CC-[0-9]{4}$' and r > 'CC-0007', 'referencia automática nueva y única: '||r;
  update public.propiedades set precio = 1234, moneda='EUR', referencia = 'HACK-1', created_at = '2000-01-01' where id = id1;
  assert (select referencia from public.propiedades where id = id1) = r, 'la referencia NO cambia al editar';
  assert (select created_at from public.propiedades where id = id1) > '2020-01-01', 'created_at no se puede falsear';
  assert (select updated_at from public.propiedades where id = id1) >= (select created_at from public.propiedades where id = id1), 'updated_at se actualiza';
  begin update public.propiedades set verificacion = 9 where id = id1; raise exception 'admite verificacion 9'; exception when check_violation then null; end;
  begin update public.propiedades set moneda = 'GBP' where id = id1; raise exception 'admite moneda GBP'; exception when check_violation then null; end;
  begin update public.propiedades set estado = 'inventado' where id = id1; raise exception 'admite estado inventado'; exception when check_violation then null; end;
  begin update public.propiedades set precio = -5 where id = id1; raise exception 'admite precio negativo'; exception when check_violation then null; end;
  -- sin precio es válido (campos opcionales)
  update public.propiedades set precio = null, moneda = null where id = id1;
  -- una sola foto principal por propiedad
  insert into public.fotos (propiedad_id,path,orden,principal) values (id1,'a.jpg',0,true);
  begin insert into public.fotos (propiedad_id,path,orden,principal) values (id1,'b.jpg',1,true); raise exception 'dos principales'; exception when unique_violation then null; end;
  -- publicar y retirar
  update public.propiedades set estado='publicado' where id = id1;
  assert (select publicada_at from public.propiedades where id = id1) is not null, 'publicada_at al publicar';
  update public.propiedades set estado='retirado' where id = id1;
  update public.propiedades set estado='publicado' where id = id1;  -- recuperar y republicar
  -- storage: admin sí puede
  insert into storage.objects (bucket_id,name) values ('fotos', id1||'/1.jpg');
  begin insert into storage.objects (bucket_id,name) values ('otro-bucket','x.jpg'); raise exception 'admin escribió en otro bucket'; exception when insufficient_privilege or check_violation then null; end;
  -- config y representantes
  update public.config set valor = jsonb_set(valor,'{eslogan}','"Nuevo"') where clave='general'; get diagnostics n = row_count; assert n = 1, 'admin edita config';
  insert into public.representantes (nombre,whatsapp) values ('Carlos','+53 5111');
  -- borrar propiedad borra sus fotos (cascade)
  delete from public.propiedades where id = id1;
  assert (select count(*) from public.fotos where propiedad_id = id1) = 0, 'cascade fotos';
end $$;
reset role;

-- ===== Visibilidad tras los cambios del admin =====
select set_config('request.jwt.claim.sub','', false);
set role anon;
do $$ begin
  update public.propiedades set precio = precio; -- no debe poder
exception when insufficient_privilege then null; end $$;
reset role;

-- ===== FASE 2: SOLICITUDES Y VISTAS DE MERCADO =====
delete from public.solicitudes; delete from public.fotos; delete from public.propiedades;
insert into public.propiedades (titulo,tipo,operacion,estado,provincia,municipio,zona,precio,moneda,publicada_at) values
 ('V1','casa','venta','publicado','La Habana','Playa','Miramar',10000,'USD', now()),
 ('V2','casa','venta','publicado','La Habana','Playa','Miramar',20000,'USD', now() - interval '30 days'),
 ('V3','casa','venta','reservado','La Habana','Plaza','Vedado',90000,'USD', now()),
 ('V4','apartamento','alquiler','publicado','La Habana','Plaza','Vedado',500,'USD', now()),
 ('V5','casa','venta','publicado','La Habana','Playa','Miramar',30000,'EUR', now()),
 ('V6','casa','venta','borrador','La Habana','Playa','Miramar',999999,'USD', null),
 ('V7','casa','venta','vendido','La Habana','Playa','Miramar',888888,'USD', now()),
 ('V8','casa','venta','retirado','Matanzas','Varadero',null,777777,'USD', now()),
 ('V9','terreno','venta','publicado','Mayabeque','Güines',null,null,null, now());

set role anon;
do $$ declare m numeric; begin
  -- Vistas: solo cuentan lo visible (publicado/reservado)
  assert (select sum(n) from public.conteo_publico) = 6, 'conteo solo con publicado+reservado: '||(select sum(n) from public.conteo_publico);
  assert not exists (select 1 from public.conteo_publico where provincia = 'Matanzas'), 'retirado no aparece en conteos';
  assert (select sum(nuevas_7d) from public.conteo_publico) = 5, 'nuevas_7d cuenta solo las de la última semana';
  -- Mediana por provincia/operación/moneda, sin mezclar monedas ni estados ocultos
  select mediana into m from public.mercado_provincia where provincia='La Habana' and operacion='venta' and moneda='USD';
  assert m = 20000, 'mediana USD venta La Habana = 20000 (10000, 20000, 90000) y es '||m;
  assert (select n_precio from public.mercado_provincia where provincia='La Habana' and operacion='venta' and moneda='USD') = 3, 'n_precio=3 (sin borrador ni vendido)';
  assert (select mediana from public.mercado_provincia where provincia='La Habana' and moneda='EUR') = 30000, 'EUR separado de USD';
  assert (select mediana from public.mercado_municipio where municipio='Playa' and operacion='venta' and moneda='USD') = 15000, 'mediana municipio Playa';
  assert not exists (select 1 from public.mercado_provincia where provincia='Mayabeque'), 'sin precio no entra en el mercado';
  -- Solicitudes: el visitante crea, pero no lee ni modifica
  insert into public.solicitudes (tipo, nombre, contacto, canal, datos) values ('comprar','Ana','+53 55555555','whatsapp','{"presupuesto":50000}');
  begin perform 1 from public.solicitudes; raise exception 'anon pudo leer solicitudes'; exception when insufficient_privilege then null; end;
  begin update public.solicitudes set estado='atendida'; raise exception 'anon pudo modificar'; exception when insufficient_privilege then null; end;
  begin delete from public.solicitudes; raise exception 'anon pudo borrar'; exception when insufficient_privilege then null; end;
  begin insert into public.solicitudes (tipo, contacto, estado) values ('comprar','+53 5555555','atendida'); raise exception 'anon fijó estado'; exception when insufficient_privilege then null; end;
  begin insert into public.solicitudes (tipo, contacto, notas) values ('comprar','+53 5555555','nota'); raise exception 'anon fijó notas'; exception when insufficient_privilege then null; end;
  -- límites del contenido (antispam básico)
  begin insert into public.solicitudes (tipo, contacto) values ('comprar','123'); raise exception 'contacto corto admitido'; exception when check_violation then null; end;
  begin insert into public.solicitudes (tipo, contacto) values ('hack','+53 55555555'); raise exception 'tipo inventado'; exception when check_violation then null; end;
  begin insert into public.solicitudes (tipo, contacto, canal) values ('alerta','+53 55555555','sms'); raise exception 'canal inventado'; exception when check_violation then null; end;
  begin insert into public.solicitudes (tipo, contacto, nombre) values ('alerta','+53 55555555', repeat('x',121)); raise exception 'nombre enorme'; exception when check_violation then null; end;
  begin insert into public.solicitudes (tipo, contacto, datos) values ('alerta','+53 55555555', jsonb_build_object('x', repeat('y',5000))); raise exception 'datos enormes'; exception when check_violation then null; end;
end $$;
reset role;

-- Usuario normal: puede crear (formularios) pero no leer lo ajeno ni administrar
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002', false);
set role authenticated;
do $$ declare n int; begin
  insert into public.solicitudes (tipo, contacto) values ('contacto','normal@correo.test');
  assert (select count(*) from public.solicitudes) = 0, 'usuario normal no ve solicitudes';
  update public.solicitudes set estado = 'atendida'; get diagnostics n = row_count; assert n = 0, 'usuario normal no modifica';
  delete from public.solicitudes; get diagnostics n = row_count; assert n = 0, 'usuario normal no borra';
end $$;
reset role;

-- Administrador: ve, anota y gestiona
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001', false);
set role authenticated;
do $$ declare n int; begin
  assert (select count(*) from public.solicitudes) = 2, 'admin ve las 2 solicitudes';
  update public.solicitudes set estado='atendida', notas='Llamada hecha' where tipo='comprar'; get diagnostics n = row_count; assert n = 1, 'admin actualiza';
  begin update public.solicitudes set estado='otra' where tipo='comprar'; raise exception 'estado inventado'; exception when check_violation then null; end;
  delete from public.solicitudes where tipo='contacto'; get diagnostics n = row_count; assert n = 1, 'admin borra';
end $$;
reset role;
select set_config('request.jwt.claim.sub','', false);

\echo SEGURIDAD OK: todas las comprobaciones pasaron
