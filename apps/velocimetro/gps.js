// Lógica pura do velocímetro (sem tela nem banco), fácil de testar.

export const VEL_MINIMA_MS = 3 / 3.6;      // abaixo de 3 km/h mostra 0
export const PRECISAO_VIAGEM_M = 30;       // só soma distância com precisão boa
const VEL_ABSURDA_MS = 90;                 // ~324 km/h: salto de GPS, ignora
const DT_MIN_S = 0.8;                      // leituras mais próximas que isso: espera a próxima
const DT_MAX_S = 5;                        // intervalo maior que isso não conta como tempo em movimento

export const UNIDADES = {
  kmh: { rotulo: 'km/h', fatorVel: 3.6, distRotulo: 'km', fatorDist: 1 / 1000 },
  mph: { rotulo: 'mph', fatorVel: 2.2369363, distRotulo: 'mi', fatorDist: 1 / 1609.344 },
};

const JANELA = { nenhuma: 1, leve: 3, forte: 6 };

// Distância em metros entre dois pontos (fórmula de haversine).
export function distanciaM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function novaViagem(agora = Date.now()) {
  return { id: 'atual', inicio: new Date(agora).toISOString(), distanciaM: 0, maxMs: 0, tempoMovS: 0 };
}

// Transforma leituras do GPS em velocidade (m/s) suavizada e atualiza a viagem.
export class Medidor {
  constructor(suavizacao = 'leve') {
    this.anterior = null;   // { lat, lon, t, precisao }
    this.leituras = [];
    this.brutas = [];       // últimas 3 leituras brutas, para a máxima
    this.setSuavizacao(suavizacao);
  }

  setSuavizacao(s) {
    this.janela = JANELA[s] || 3;
    this.leituras = this.leituras.slice(-this.janela);
  }

  // pos: { coords: { latitude, longitude, accuracy, speed }, timestamp }
  // Retorna { velMs, precisao, bruta } e altera `viagem` (se passada).
  processar(pos, viagem) {
    const c = pos.coords;
    const atual = { lat: c.latitude, lon: c.longitude, t: pos.timestamp, precisao: c.accuracy };
    const ant = this.anterior;
    const dt = ant ? (atual.t - ant.t) / 1000 : 0;
    const temVelAparelho = typeof c.speed === 'number' && c.speed >= 0 && Number.isFinite(c.speed);

    // Duas leituras quase juntas dão distância/tempo enorme e falso: ignora esta
    // e mede o trecho inteiro na próxima (a velocidade do aparelho, se houver, vale).
    if (ant && dt < DT_MIN_S && !temVelAparelho) {
      return { velMs: this.media(), precisao: atual.precisao, bruta: null };
    }
    const dist = ant ? distanciaM(ant.lat, ant.lon, atual.lat, atual.lon) : 0;

    // 1) velocidade bruta: a do iPhone se existir; senão distância / tempo
    let bruta = null;
    if (temVelAparelho) bruta = c.speed;
    else if (ant && dt > 0 && dt <= 10) bruta = dist / dt;
    if (bruta != null && bruta > VEL_ABSURDA_MS) bruta = null;

    // 2) suavização: média das últimas N leituras
    if (bruta != null) {
      this.leituras.push(bruta);
      if (this.leituras.length > this.janela) this.leituras.shift();
      this.brutas.push(bruta);
      if (this.brutas.length > 3) this.brutas.shift();
    }
    const velMs = this.media();

    // 3) viagem: só com precisão boa nas duas pontas e em movimento
    if (viagem && ant && dt > 0) {
      const boa = atual.precisao <= PRECISAO_VIAGEM_M && ant.precisao <= PRECISAO_VIAGEM_M;
      const emMovimento = velMs != null && velMs >= VEL_MINIMA_MS;
      if (boa && emMovimento && dist / dt <= VEL_ABSURDA_MS) {
        viagem.distanciaM += dist;
        viagem.tempoMovS += Math.min(dt, DT_MAX_S);
        // Máxima pela mediana das últimas 3 leituras: um pico isolado não conta.
        if (this.brutas.length === 3) {
          const mediana = [...this.brutas].sort((x, y) => x - y)[1];
          const candidata = Math.min(velMs, mediana);
          if (candidata > viagem.maxMs) viagem.maxMs = candidata;
        }
      }
    }

    this.anterior = atual;
    return { velMs, precisao: atual.precisao, bruta };
  }

  // Média das últimas leituras (null se ainda não há nenhuma); abaixo do mínimo = 0.
  media() {
    if (!this.leituras.length) return null;
    const v = this.leituras.reduce((s, x) => s + x, 0) / this.leituras.length;
    return v < VEL_MINIMA_MS ? 0 : v;
  }

  zerarSuavizacao() {
    this.leituras = [];
    this.brutas = [];
  }
}

export function mediaMs(viagem) {
  return viagem.tempoMovS > 0 ? viagem.distanciaM / viagem.tempoMovS : 0;
}

export function nivelGps(precisao) {
  if (precisao == null) return 'sem';
  if (precisao <= 15) return 'bom';
  if (precisao <= 50) return 'medio';
  return 'ruim';
}

export function formatarTempo(s) {
  s = Math.floor(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${m}:${p(ss)}`;
}
