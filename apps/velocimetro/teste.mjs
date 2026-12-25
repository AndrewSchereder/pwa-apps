// Testes da lógica do GPS: node apps/velocimetro/teste.mjs
import assert from 'node:assert';
import { Medidor, distanciaM, novaViagem, mediaMs, nivelGps, formatarTempo, UNIDADES } from './gps.js';

// 1 grau de latitude ≈ 111,2 km
assert.ok(Math.abs(distanciaM(0, 0, 1, 0) - 111195) < 50);

// Leituras simuladas: andando para o norte a `ms` m/s, uma por segundo.
const passoLat = (m) => m / 111195;
function rodar(medidor, viagem, ms, n, { t0 = 0, lat0 = 0, precisao = 5, speed = null } = {}) {
  let r;
  for (let i = 0; i < n; i++) {
    r = medidor.processar({ coords: { latitude: lat0 + passoLat(ms * i), longitude: 0, accuracy: precisao, speed },
      timestamp: t0 + i * 1000 }, viagem);
  }
  return r;
}

// Sem coords.speed: calcula pela distância (100 km/h = 27,78 m/s)
let m = new Medidor('nenhuma'); let v = novaViagem();
let r = rodar(m, v, 27.78, 11);
assert.ok(Math.abs(r.velMs * 3.6 - 100) < 0.5, `vel ${r.velMs * 3.6}`);
assert.ok(Math.abs(v.distanciaM - 277.8) < 1, `dist ${v.distanciaM}`);
assert.equal(v.tempoMovS, 10);
assert.ok(Math.abs(mediaMs(v) * 3.6 - 100) < 0.5);
assert.ok(Math.abs(v.maxMs * 3.6 - 100) < 0.5);

// Com coords.speed: usa o valor do aparelho
m = new Medidor('nenhuma');
r = m.processar({ coords: { latitude: 0, longitude: 0, accuracy: 5, speed: 20 }, timestamp: 0 });
assert.equal(r.velMs, 20);

// Parado com ruído do GPS (< 3 km/h) mostra 0 e não soma distância
m = new Medidor('leve'); v = novaViagem();
r = rodar(m, v, 0.5, 10);
assert.equal(r.velMs, 0);
assert.equal(v.distanciaM, 0);

// Precisão ruim (60 m) não soma viagem
m = new Medidor('nenhuma'); v = novaViagem();
rodar(m, v, 20, 5, { precisao: 60 });
assert.equal(v.distanciaM, 0);

// Salto absurdo do GPS (2 km em 1 s) é ignorado
m = new Medidor('nenhuma'); v = novaViagem();
rodar(m, v, 20, 3);
const antes = v.distanciaM;
r = m.processar({ coords: { latitude: 1, longitude: 0, accuracy: 5, speed: null }, timestamp: 3000 }, v);
assert.equal(v.distanciaM, antes);
assert.ok(r.velMs < 25);

// Suavização: média das últimas 3 leituras
m = new Medidor('leve');
for (const [t, s] of [[0, 10], [1000, 20], [2000, 30]]) {
  r = m.processar({ coords: { latitude: 0, longitude: 0, accuracy: 5, speed: s }, timestamp: t });
}
assert.equal(r.velMs, 20);

assert.equal(nivelGps(8), 'bom'); assert.equal(nivelGps(40), 'medio'); assert.equal(nivelGps(80), 'ruim');
assert.equal(formatarTempo(65), '1:05'); assert.equal(formatarTempo(3725), '1:02:05');
assert.equal(Math.round(27.78 * UNIDADES.mph.fatorVel), 62);
// Leituras quase juntas (0,3 s) não geram pico falso
m = new Medidor('nenhuma'); v = novaViagem();
rodar(m, v, 22.22, 4);
r = m.processar({ coords: { latitude: passoLat(22.22 * 3.3), longitude: 0, accuracy: 5, speed: null }, timestamp: 3300 }, v);
assert.ok(Math.abs(r.velMs - 22.22) < 0.5, `pico ${r.velMs}`);
r = m.processar({ coords: { latitude: passoLat(22.22 * 4), longitude: 0, accuracy: 5, speed: null }, timestamp: 4000 }, v);
assert.ok(Math.abs(r.velMs - 22.22) < 0.5, `depois ${r.velMs}`);
assert.ok(v.maxMs < 23, `max ${v.maxMs}`);
assert.ok(Math.abs(v.distanciaM - 22.22 * 4) < 1);

// Um pico isolado (vindo do aparelho) não vira a máxima
m = new Medidor('nenhuma'); v = novaViagem();
for (const [i, sp] of [[0, 20], [1, 20], [2, 20], [3, 60], [4, 20], [5, 20]].map(([i, sp]) => [i, sp])) {
  m.processar({ coords: { latitude: passoLat(20 * i), longitude: 0, accuracy: 5, speed: sp }, timestamp: i * 1000 }, v);
}
assert.ok(v.maxMs <= 20.01, `max com pico ${v.maxMs}`);

console.log('velocimetro: testes OK');
