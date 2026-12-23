import { Calculadora, calcular, formatar } from './calc.js';
import { criarContador, contagemOk } from './contador.js';
import { abrirBanco } from '../../shared/db.js';
import { exportarBackup, lerBackup } from '../../shared/backup.js';

const APP = 'calc-tempo';
const LIMITE = 100;
const $ = (id) => document.getElementById(id);

let db = null;          // se o banco falhar, a calculadora segue funcionando
let historico = [];     // mais recente primeiro
let memoria = null;

const calc = new Calculadora((item) => {
  const reg = { id: crypto.randomUUID(), ts: Date.now(), ...item };
  historico.unshift(reg);
  salvar(() => db.put('historico', reg));
  cortarHistorico();
});

async function salvar(fn) {
  if (!db) return;
  try { await fn(); } catch (e) { console.error('Falha ao salvar', e); }
}

function cortarHistorico() {
  for (const velho of historico.splice(LIMITE)) salvar(() => db.delete('historico', velho.id));
}

// ---------- visor ----------
function desenhar() {
  const valor = $('valor');
  valor.textContent = calc.visor();
  $('linha').textContent = calc.linha();
  $('modo').textContent = calc.modo();
  $('sep').textContent = !calc.atual && calc.tipo === 'n' ? ',' : ':';
  $('mem').hidden = !memoria;
  $('mem').textContent = memoria ? `M ${formatar(memoria)}` : '';
  document.querySelectorAll('.op').forEach((b) => b.classList.toggle('ativa', b.dataset.t === calc.op));
  ajustar(valor, innerHeight <= 480 ? 40 : 80);
  ajustar($('linha'), 20);
}

// Diminui a fonte até o texto caber na largura.
function ajustar(el, max) {
  el.style.fontSize = max + 'px';
  el.style.width = 'max-content';
  const largura = el.offsetWidth;
  el.style.width = '';
  const livre = el.parentElement.clientWidth - 16;
  if (largura > livre) el.style.fontSize = Math.floor(max * livre / largura) + 'px';
}

let relogioAviso;
function avisar(texto, rotulo, acao) {
  const aviso = $('aviso');
  const fechar = () => { aviso.classList.remove('on', 'com-acao'); aviso.querySelector('button')?.remove(); };
  aviso.textContent = texto;
  aviso.classList.toggle('com-acao', !!acao);
  if (acao) {
    const b = document.createElement('button');
    b.textContent = rotulo;
    b.onclick = () => { fechar(); acao(); };
    aviso.append(b);
  }
  aviso.classList.add('on');
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(fechar, acao ? 5000 : 2200);
}

// ---------- contador e abas ----------
const contador = criarContador(
  (total) => salvar(() => db.put('config', { id: 'contador', valor: total })),
  avisar,
);

let aba = 'calculadora';
function trocarAba(nova) {
  aba = nova;
  for (const id of ['calculadora', 'contador']) $(id).hidden = id !== aba;
  document.querySelectorAll('[data-aba]').forEach((b) => {
    if (b.dataset.aba === aba) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('abre-hist').style.visibility = aba === 'calculadora' ? '' : 'hidden';
  localStorage.setItem('calc-tempo:aba', aba);
  if (aba === 'calculadora') desenhar(); // a fonte do visor depende da largura visível
}
document.querySelectorAll('[data-aba]').forEach((b) => { b.onclick = () => trocarAba(b.dataset.aba); });

function lado(novo) {
  $('contador').dataset.lado = novo;
  localStorage.setItem('calc-tempo:lado', novo);
  document.querySelectorAll('[data-lado-mais]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.ladoMais === novo));
}
document.querySelectorAll('[data-lado-mais]').forEach((b) => { b.onclick = () => lado(b.dataset.ladoMais); });
lado(localStorage.getItem('calc-tempo:lado') === 'esquerda' ? 'esquerda' : 'direita');

// ---------- teclado ----------
function tecla(t) {
  if (t === 'M') return abrir('memoria');
  if (t === 'AC') calc.limpar();
  else if (t === 'apagar') calc.apagar();
  else if (t === 'sep') calc.separador();
  else if (t === 'alternar') calc.alternar();
  else if (t === '=') calc.igual();
  else if (/^\d$/.test(t)) calc.digito(t);
  else calc.operador(t);
  desenhar();
}

$('teclado').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) tecla(b.dataset.t);
});

const FISICO = { '*': '×', x: '×', '/': '÷', '-': '−', '+': '+', '=': '=', Enter: '=', Backspace: 'apagar', Escape: 'AC', Delete: 'AC', ':': 'sep', '.': 'sep', ',': 'sep', r: 'alternar', m: 'M' };
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (aba === 'contador') {
    if (e.key === '+' || e.key === 'ArrowUp') contador.somar();
    else if (e.key === '-' || e.key === 'ArrowDown') contador.subtrair();
    return;
  }
  const t = /^\d$/.test(e.key) ? e.key : FISICO[e.key];
  if (!t) return;
  e.preventDefault();
  tecla(t);
});
document.addEventListener('touchstart', () => {}, { passive: true }); // liga o :active no iOS

// ---------- painéis ----------
function abrir(id) {
  if (id === 'historico') desenharHistorico();
  if (id === 'memoria') {
    $('mem-valor').textContent = memoria ? formatar(memoria) : 'Vazia';
    for (const b of document.querySelectorAll('[data-m]')) {
      b.disabled = b.dataset.m === 'guardar' ? calc.erro : !memoria || (calc.erro && b.dataset.m !== 'limpar');
    }
  }
  $(id).showModal();
}

document.addEventListener('click', (e) => {
  const abre = e.target.closest('[data-abre]');
  if (abre) abrir(abre.dataset.abre);
  // Fecha no botão ou tocando fora (o fundo conta como o próprio dialog).
  if (e.target.closest('[data-fecha]')) e.target.closest('dialog').close();
  else if (e.target.matches('dialog')) {
    const r = e.target.getBoundingClientRect();
    if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right) e.target.close();
  }
});

function desenharHistorico() {
  $('vazio').hidden = historico.length > 0;
  $('lista').replaceChildren(...historico.map((h) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const conta = document.createElement('small');
    const res = document.createElement('strong');
    conta.textContent = h.conta + ' =';
    res.textContent = formatar(h.res);
    b.append(conta, res);
    b.onclick = () => { calc.usar(h.res); $('historico').close(); desenhar(); };
    li.append(b);
    return li;
  }));
}

$('memoria').addEventListener('click', (e) => {
  const acao = e.target.closest('[data-m]')?.dataset.m;
  if (!acao) return;
  if (acao === 'usar') calc.usar(memoria);
  else if (acao === 'guardar') memoria = { ...calc.valor() };
  else if (acao === 'limpar') memoria = null;
  else {
    const r = calcular(memoria, acao === 'somar' ? '+' : '−', calc.valor());
    if (!r) return avisar('Não dá para juntar tempo com número');
    memoria = r;
  }
  if (acao !== 'usar') salvar(() => db.put('config', { id: 'memoria', valor: memoria }));
  $('memoria').close();
  desenhar();
});

// ---------- ajustes ----------
$('exportar').onclick = async () => {
  try {
    if (await exportarBackup(db) !== 'cancelado') avisar('Backup exportado');
  } catch { avisar('Não foi possível exportar'); }
};
$('importar').onclick = () => $('arquivo').click();

const valorOk = (v) => v && (v.k === 't' || v.k === 'n') && Number.isFinite(v.v);
$('arquivo').onchange = async (e) => {
  const arquivo = e.target.files[0];
  e.target.value = '';
  if (!arquivo) return;
  try {
    const { dados } = await lerBackup(arquivo, db);
    const novos = (dados.historico ?? [])
      .filter((h) => typeof h.id === 'string' && Number.isFinite(h.ts) && typeof h.conta === 'string' && valorOk(h.res))
      .map(({ id, ts, conta, res }) => ({ id, ts, conta, res: { k: res.k, v: res.v } }));
    // Junta com o que já existe; o mesmo item não entra duas vezes.
    const juntos = new Map([...historico, ...novos].map((h) => [h.id, h]));
    historico = [...juntos.values()].sort((a, b) => b.ts - a.ts);
    for (const h of novos) await salvar(() => db.put('historico', h));
    cortarHistorico();
    const mem = dados.config?.find((c) => c.id === 'memoria')?.valor;
    if (valorOk(mem)) {
      memoria = { k: mem.k, v: mem.v };
      await salvar(() => db.put('config', { id: 'memoria', valor: memoria }));
    }
    const contagem = dados.config?.find((c) => c.id === 'contador')?.valor;
    if (contagemOk(contagem)) contador.mudar(contagem);
    $('ajustes').close();
    desenhar();
    avisar('Backup importado');
  } catch {
    $('ajustes').close();
    avisar('Este arquivo não é um backup do Calc Tempo');
  }
};

$('apagar-hist').onclick = () => { $('ajustes').close(); $('confirma').showModal(); };
$('confirma-sim').onclick = () => {
  historico = [];
  salvar(() => db.clear('historico'));
  $('confirma').close();
  avisar('Histórico apagado');
};

// ---------- início ----------
trocarAba(localStorage.getItem('calc-tempo:aba') === 'contador' ? 'contador' : 'calculadora');
desenhar();
addEventListener('resize', desenhar);

try {
  db = await abrirBanco(APP, 1, {
    1: (idb) => {
      idb.createObjectStore('historico', { keyPath: 'id' });
      idb.createObjectStore('config', { keyPath: 'id' });
    },
  });
  const salvos = await db.all('historico');
  historico = [...historico, ...salvos].sort((a, b) => b.ts - a.ts);
  memoria ??= (await db.get('config', 'memoria'))?.valor ?? null;
  const contagem = (await db.get('config', 'contador'))?.valor;
  // Soma, para não perder toques dados antes de o banco abrir.
  if (contagemOk(contagem)) contador.mudar(contador.total() + contagem);
  desenhar();
} catch (e) { console.error('Banco indisponível', e); }

navigator.storage?.persist?.();
navigator.serviceWorker?.register('./sw.js').catch((e) => console.error('Service worker', e));
