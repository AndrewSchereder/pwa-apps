// Velocímetro HUD — veja SPEC.md (fonte da verdade).
import { abrirBanco } from '../../shared/db.js';
import { exportarBackup, escolherArquivo, lerBackup } from '../../shared/backup.js';
import { confirmar, avisar, toast, iniciarPWA } from '../../shared/ui.js';
import { Medidor, UNIDADES, novaViagem, mediaMs, nivelGps, formatarTempo } from './gps.js';

const SLUG = 'velocimetro';
const CORES_HUD = { verde: '#22FF66', branco: '#FFFFFF', ciano: '#22E5FF', ambar: '#FFB020' };
const AJUSTES_PADRAO = {
  id: 'ajustes', unidade: 'kmh', limite: 0, bipe: true, corHud: 'verde',
  espelhar: true, rotacao: 0, suavizacao: 'leve',
};
const SEM_SINAL_MS = 5000;     // sem leitura há 5 s → mostra "--"
const SALVAR_VIAGEM_MS = 10000;
const BIPE_INTERVALO_MS = 10000;

// ---------- Banco ----------
const db = await abrirBanco(SLUG, 1, {
  1: (idb) => {
    idb.createObjectStore('ajustes', { keyPath: 'id' });
    idb.createObjectStore('viagem', { keyPath: 'id' });
  },
});

let ajustes = { ...AJUSTES_PADRAO, ...(await db.get('ajustes', 'ajustes')) };
let viagem = (await db.get('viagem', 'atual')) || novaViagem();
const medidor = new Medidor(ajustes.suavizacao);

iniciarPWA();

// ---------- Elementos ----------
const $ = (id) => document.getElementById(id);
const el = {
  vel: $('vel'), unidade: $('unidade'), limiteTxt: $('limite-txt'),
  gps: $('gps'), gpsTxt: $('gps-txt'),
  max: $('v-max'), media: $('v-media'), dist: $('v-dist'), distUn: $('v-dist-un'), tempo: $('v-tempo'),
  painel: $('painel'), inicio: $('inicio'), avisoGps: $('aviso-gps'),
  dlg: $('dlg-ajustes'), form: document.querySelector('#dlg-ajustes form'),
};

// ---------- Estado em tempo real ----------
let velAtualMs = null;
let precisaoAtual = null;
let ultimaLeitura = 0;
let ultimoBipe = 0;
let watchId = null;
let wakeLock = null;
let audioCtx = null;
let hud = false;

// ---------- Aplicar ajustes na tela ----------
function aplicarAjustes() {
  const root = document.documentElement.style;
  const rot = Number(ajustes.rotacao) || 0;
  const girado = rot === 90 || rot === 270;
  root.setProperty('--rot', `${rot}deg`);
  root.setProperty('--larg', girado ? '100dvh' : '100vw');
  root.setProperty('--alt', girado ? '100vw' : '100dvh');
  root.setProperty('--espelho', hud && ajustes.espelhar ? '-1' : '1');
  root.setProperty('--cor-hud', CORES_HUD[ajustes.corHud] || CORES_HUD.verde);
  document.body.classList.toggle('girado', girado);
  document.body.classList.toggle('hud', hud);
  document.querySelector('meta[name="theme-color"]').content = hud ? '#000000' : '#0F172A';
  el.unidade.textContent = UNIDADES[ajustes.unidade].rotulo;
  el.distUn.textContent = UNIDADES[ajustes.unidade].distRotulo;
  const lim = Number(ajustes.limite) || 0;
  el.limiteTxt.textContent = lim ? `Alerta acima de ${lim} ${UNIDADES[ajustes.unidade].rotulo}` : '';
  el.limiteTxt.classList.toggle('oculto', !lim);
  medidor.setSuavizacao(ajustes.suavizacao);
  desenhar();
}

// ---------- Desenho ----------
function desenhar() {
  const u = UNIDADES[ajustes.unidade];
  const semSinal = velAtualMs == null || Date.now() - ultimaLeitura > SEM_SINAL_MS;
  const vel = semSinal ? null : Math.round(velAtualMs * u.fatorVel);
  el.vel.textContent = vel == null ? '--' : String(vel);

  const nivel = semSinal ? 'sem' : nivelGps(precisaoAtual);
  el.gps.className = `gps ${nivel}`;
  el.gpsTxt.textContent = nivel === 'sem' ? 'Sem GPS' : `GPS ±${Math.round(precisaoAtual)} m`;

  el.max.textContent = Math.round(viagem.maxMs * u.fatorVel);
  el.media.textContent = Math.round(mediaMs(viagem) * u.fatorVel);
  el.dist.textContent = (viagem.distanciaM * u.fatorDist).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  el.tempo.textContent = formatarTempo(viagem.tempoMovS);

  // Alerta de limite
  const lim = Number(ajustes.limite) || 0;
  const acima = lim > 0 && vel != null && vel > lim;
  document.body.classList.toggle('acima', acima);
  if (acima && ajustes.bipe && Date.now() - ultimoBipe > BIPE_INTERVALO_MS) {
    ultimoBipe = Date.now();
    bipe();
  }
}

// ---------- GPS ----------
function iniciarGps() {
  if (!('geolocation' in navigator)) {
    el.avisoGps.textContent = 'Este aparelho não tem GPS disponível no navegador.';
    return;
  }
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  medidor.anterior = null; // não soma o trecho em que o app ficou fechado
  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const r = medidor.processar(pos, viagem);
      if (r.velMs != null) velAtualMs = r.velMs;
      precisaoAtual = r.precisao;
      ultimaLeitura = Date.now();
      desenhar();
    },
    (erro) => {
      if (erro.code === erro.PERMISSION_DENIED) {
        avisar('O app precisa da sua localização para medir a velocidade. ' +
          'No iPhone: Ajustes > Privacidade e Segurança > Serviços de Localização > ' +
          'Sites do Safari > "Durante o Uso". Depois feche e abra o app de novo.', 'Localização negada');
      }
      desenhar();
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
  );
}

// ---------- Tela sempre ligada ----------
async function pedirWakeLock() {
  const info = $('info-wakelock');
  if (!('wakeLock' in navigator)) {
    info.textContent = 'Este iPhone não deixa o app manter a tela ligada. Ajuste em Ajustes > Tela e Brilho > Bloqueio Automático > Nunca, enquanto dirige.';
    return;
  }
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    info.textContent = 'Tela sempre ligada: ativa ✅';
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch (e) {
    info.textContent = 'Não foi possível manter a tela ligada: ' + e.message;
  }
}

// ---------- Bipe (Web Audio; liberado no toque em "Iniciar") ----------
function liberarAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = audioCtx || new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
function bipe() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  for (const [ini, freq] of [[0, 880], [0.18, 1175]]) {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t + ini);
    g.gain.exponentialRampToValueAtTime(0.4, t + ini + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + ini + 0.15);
    o.connect(g).connect(audioCtx.destination);
    o.start(t + ini);
    o.stop(t + ini + 0.16);
  }
}

// ---------- Viagem ----------
async function salvarViagem() {
  await db.put('viagem', viagem);
}
setInterval(salvarViagem, SALVAR_VIAGEM_MS);
setInterval(desenhar, 1000); // detecta "sem sinal" mesmo sem novas leituras

// ---------- Modo HUD ----------
let timerControles = null;
function alternarHud() {
  hud = !hud;
  document.body.classList.remove('mostrar-controles');
  aplicarAjustes();
}
function mostrarControles() {
  document.body.classList.add('mostrar-controles');
  clearTimeout(timerControles);
  timerControles = setTimeout(() => document.body.classList.remove('mostrar-controles'), 3000);
}

// Toque duplo em qualquer lugar (fora dos botões) alterna o HUD.
let ultimoToque = 0;
el.painel.addEventListener('click', (ev) => {
  if (ev.target.closest('button')) return;
  const agora = Date.now();
  if (agora - ultimoToque < 350) {
    ultimoToque = 0;
    alternarHud();
  } else {
    ultimoToque = agora;
    if (hud) mostrarControles();
  }
});

// ---------- Botões ----------
$('b-iniciar').onclick = () => {
  liberarAudio();
  iniciarGps();
  pedirWakeLock();
  el.inicio.classList.add('oculto');
};
$('b-hud').onclick = alternarHud;
$('b-zerar').onclick = async () => {
  const ok = await confirmar('Zerar distância, máxima, média e tempo da viagem atual?', { titulo: 'Zerar viagem', ok: 'Zerar', perigo: true });
  if (!ok) return;
  viagem = novaViagem();
  medidor.zerarSuavizacao();
  await salvarViagem();
  desenhar();
  toast('Viagem zerada');
};

$('b-ajustes').onclick = () => {
  const f = el.form.elements;
  f.unidade.value = ajustes.unidade;
  f.limite.value = ajustes.limite || 0;
  f.bipe.checked = !!ajustes.bipe;
  f.corHud.value = ajustes.corHud;
  f.espelhar.checked = !!ajustes.espelhar;
  f.rotacao.value = String(ajustes.rotacao);
  f.suavizacao.value = ajustes.suavizacao;
  el.dlg.showModal();
};

// Cada mudança nos ajustes vale na hora e é salva.
el.form.addEventListener('change', async () => {
  const f = el.form.elements;
  ajustes = {
    ...ajustes,
    unidade: f.unidade.value,
    limite: Math.max(0, Math.round(Number(f.limite.value) || 0)),
    bipe: f.bipe.checked,
    corHud: f.corHud.value,
    espelhar: f.espelhar.checked,
    rotacao: Number(f.rotacao.value),
    suavizacao: f.suavizacao.value,
  };
  if (ajustes.bipe) liberarAudio();
  aplicarAjustes();
  await db.put('ajustes', ajustes);
});

$('b-exportar').onclick = async () => {
  await salvarViagem();
  const r = await exportarBackup(db);
  if (r === 'baixado') toast('Backup baixado');
};
$('b-importar').onclick = async () => {
  const arq = await escolherArquivo();
  if (!arq) return;
  try {
    const backup = await lerBackup(arq, db);
    if (!(await confirmar('Substituir ajustes e viagem atual pelos do backup?', { titulo: 'Importar backup', ok: 'Importar', perigo: true }))) return;
    await db.restaurar(backup.dados);
    ajustes = { ...AJUSTES_PADRAO, ...(await db.get('ajustes', 'ajustes')) };
    viagem = (await db.get('viagem', 'atual')) || novaViagem();
    el.dlg.close();
    aplicarAjustes();
    toast('Backup importado ✅');
  } catch (e) {
    avisar(e.message, 'Não foi possível importar');
  }
};

// ---------- Ciclo de vida ----------
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    salvarViagem();
  } else if (el.inicio.classList.contains('oculto')) {
    // A tela ligada é liberada quando o app sai da frente: pede de novo.
    if (!wakeLock) pedirWakeLock();
    iniciarGps();
  }
});

aplicarAjustes();

// Se a localização já foi permitida antes, mostra a dica na tela inicial.
if (navigator.permissions && navigator.permissions.query) {
  navigator.permissions.query({ name: 'geolocation' }).then((p) => {
    if (p.state === 'denied') el.avisoGps.textContent = 'Localização bloqueada: libere nos Ajustes do iPhone.';
  }).catch(() => {});
}
