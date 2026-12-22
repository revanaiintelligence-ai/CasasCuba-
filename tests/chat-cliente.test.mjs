import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizar } from '../lib/chat-cliente.mjs';

test('sustituye carné y teléfonos antes de enviar o guardar', () => {
  const t = sanitizar('Mi carné es 80010101234 y mi teléfono +53 5555 0000, ¿hay casas en Playa?');
  assert.ok(!/\d{8,}/.test(t.replace(/\D+/g, ' ').replace(/\s/g, '')) || t.includes('[DATO RETIRADO]'));
  assert.ok(!t.includes('80010101234'));
  assert.ok(!t.includes('5555'));
  assert.match(t, /\[DATO RETIRADO\]/);
  assert.match(t, /casas en Playa/);
});

test('no toca textos normales ni años', () => {
  assert.equal(sanitizar('Busco una casa de 3 habitaciones en 2026'), 'Busco una casa de 3 habitaciones en 2026');
});
