import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../lib/clientes.mjs';

const base = { nombre: 'Ana', telefono: '+53 5555 5555', tipo: 'comprador', palabra_clave: 'Mirador2026', consentimiento: true };

test('registro válido normaliza teléfono, nombre y palabra clave', () => {
  const r = C.validarRegistro(base);
  assert.equal(r.ok, true);
  assert.equal(r.valor.telefono, '+5355555555');
  assert.equal(r.valor.palabra_clave, 'mirador2026');
});

test('todos los campos son obligatorios', () => {
  const r = C.validarRegistro({});
  assert.equal(r.ok, false);
  for (const c of ['nombre', 'telefono', 'tipo', 'palabra_clave', 'consentimiento']) assert.ok(r.errores[c], c);
});

test('el nombre no admite apellidos', () => {
  assert.equal(C.validarRegistro({ ...base, nombre: 'Ana Pérez' }).ok, false);
});

test('tipo otro exige descripción', () => {
  assert.equal(C.validarRegistro({ ...base, tipo: 'otro' }).ok, false);
  assert.equal(C.validarRegistro({ ...base, tipo: 'otro', tipo_otro: 'Arrendador' }).ok, true);
});

test('palabra clave: mínimo 6, sin espacios', () => {
  assert.equal(C.normalizarPalabraClave('abc12'), null);
  assert.equal(C.normalizarPalabraClave('abc 123'), null);
  assert.equal(C.normalizarPalabraClave('abc123'), 'abc123');
});

test('el hash no contiene la palabra clave y verifica bien', async () => {
  const sal = C.nuevaSal();
  const h = await C.hashPalabraClave('mirador2026', sal);
  assert.ok(!h.includes('mirador'));
  assert.equal(await C.verificarPalabraClave('mirador2026', sal, h), true);
  assert.equal(await C.verificarPalabraClave('otra2026', sal, h), false);
});

test('la misma palabra clave da el mismo índice; otra distinta, otro índice', async () => {
  const s = 'secreto-del-servidor';
  assert.equal(await C.indiceUnico('abc123', s), await C.indiceUnico('abc123', s));
  assert.notEqual(await C.indiceUnico('abc123', s), await C.indiceUnico('abc124', s));
});

test('tras 5 fallos se bloquea 15 minutos', () => {
  let estado = {};
  for (let i = 0; i < 4; i++) estado = { ...estado, ...C.trasIntentoFallido(estado) };
  assert.equal(C.estaBloqueado(estado), false);
  estado = { ...estado, ...C.trasIntentoFallido(estado) };
  assert.equal(C.estaBloqueado(estado), true);
  assert.equal(C.estaBloqueado(estado, Date.now() + 16 * 60 * 1000), false);
});
