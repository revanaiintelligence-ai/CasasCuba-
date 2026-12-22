import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraerSenal } from '../lib/demanda.mjs';

test('zona, tipo, habitaciones y presupuesto', () => {
  assert.deepEqual(extraerSenal('Busco una casa de tres cuartos en Nuevo Vedado hasta 150,000 USD'), {
    tipo_senal: 'busqueda', zona: 'Nuevo Vedado', municipio: 'Plaza', provincia: 'La Habana',
    tipo_inmueble: 'casa', habitaciones: 3, presupuesto_max: 150000, moneda: 'USD', registrado_por: 'gemini'
  });
});

test('rango en miles sin moneda no inventa la moneda', () => {
  const s = extraerSenal('apartamento en Miramar entre 80 y 120 mil');
  assert.equal(s.presupuesto_min, 80000);
  assert.equal(s.presupuesto_max, 120000);
  assert.equal(s.moneda, undefined);
});

test('superficie y años no son presupuesto', () => {
  assert.equal(extraerSenal('casa de 473 m2 construida en 1950').presupuesto_max, undefined);
});

test('"en regla" y "en la playa" no son municipios', () => {
  assert.equal(extraerSenal('¿Los papeles están en regla?').municipio, undefined);
  assert.equal(extraerSenal('quiero una casa en la playa').municipio, undefined);
  assert.equal(extraerSenal('casas en Playa').municipio, 'Playa');
});

test('pregunta frecuente sin búsqueda y mensaje sin señal', () => {
  assert.equal(extraerSenal('¿Qué documentos necesito?').tipo_senal, 'pregunta');
  assert.equal(extraerSenal('Hola, buenas tardes'), null);
});
