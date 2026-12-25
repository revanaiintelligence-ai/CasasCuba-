import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metricas, hashMedio, distanciaHash } from '../public/js/fotos-calidad.mjs';

test('brillo medio y nitidez: una imagen lisa tiene nitidez 0 y una con bordes mucho más', () => {
  const lisa = new Uint8Array(100).fill(120);
  const m1 = metricas(lisa, 10, 10);
  assert.equal(m1.brillo, 120);
  assert.equal(m1.nitidez, 0);
  const tablero = new Uint8Array(100);
  for (let i = 0; i < 100; i++) tablero[i] = ((i % 10) + Math.floor(i / 10)) % 2 ? 255 : 0;
  const m2 = metricas(tablero, 10, 10);
  assert.ok(m2.nitidez > 1000);
});

test('imagen oscura tiene brillo bajo', () => {
  assert.ok(metricas(new Uint8Array(64).fill(20), 8, 8).brillo < 30);
});

test('hash: la misma imagen da distancia 0; una invertida da distancia alta', () => {
  const a = Array.from({ length: 64 }, (_, i) => (i % 8) * 30);
  const b = a.map((v) => 255 - v);
  assert.equal(distanciaHash(hashMedio(a), hashMedio(a)), 0);
  assert.ok(distanciaHash(hashMedio(a), hashMedio(b)) >= 60);
});

test('hash casi igual (una variación pequeña) queda cerca', () => {
  const a = Array.from({ length: 64 }, (_, i) => (i * 37) % 255);
  const b = a.slice(); b[5] += 3;
  assert.ok(distanciaHash(hashMedio(a), hashMedio(b)) <= 2);
});
