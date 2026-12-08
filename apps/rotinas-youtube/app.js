// Rotinas YouTube — veja SPEC.md (fonte da verdade).
import { abrirBanco, hojeISO, dataLocal } from '../../shared/db.js';
import { exportarBackup, escolherArquivo, lerBackup } from '../../shared/backup.js';
import { esc, confirmar, avisar, toast, formulario, iniciarPWA } from '../../shared/ui.js';
import { fazerHoje, descreverFrequencia, calcularSequencia, proximoId, rotuloDia } from './regras.js';

const SLUG = 'rotinas-youtube';

// ---------- Listas ----------
const STATUS_PROJ = ['Em Validação', 'Validado - Escalar', 'Pausado'];
const ETAPAS = [
  { valor: 'Pesquisa & Fontes', rotulo: 'Pesquisa & Fontes' },
  { valor: 'Roteiro & TTS', rotulo: 'Roteiro & TTS' },
  { valor: 'Animacao Claude Code', rotulo: 'Animação (Claude Code)' },
  { valor: 'Render & Shorts', rotulo: 'Render & Shorts' },
  { valor: 'Publicacao & SEO', rotulo: 'Publicação & SEO' },
];
const TIPOS = [
  { valor: 'Diaria', rotulo: 'Diária' },
  { valor: 'Semanal', rotulo: 'Semanal' },
  { valor: 'Mensal_Dia_Semana', rotulo: 'Mensal (dia da semana)' },
];
const DIAS = ['Todos', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado', 'Domingo'];
const OCORRENCIAS = ['Toda Semana', '1a Semana do Mes', '2a Semana do Mes', '3a Semana do Mes', '4a Semana do Mes'];
const OCORR_ROTULO = (o) => (o === 'Toda Semana' ? 'Toda semana' : `${o[0]}ª semana do mês`);
const STATUS_EP = [
  { valor: 'Ideia', rotulo: 'Ideia' },
  { valor: 'Em Producao', rotulo: 'Em produção' },
  { valor: 'Pronto para Postar', rotulo: 'Pronto para postar' },
  { valor: 'Publicado', rotulo: 'Publicado' },
];

const rotuloDe = (lista, v) => (lista.find((o) => o.valor === v) || { rotulo: v }).rotulo;
const classeStatus = (s) => 'st-' + s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]+/g, '-');
const dataBR = (iso) => (iso ? dataLocal(iso).toLocaleDateString('pt-BR') : '');

function publicados(projetoId, episodios) {
  return episodios.filter((e) => e.projetoId === projetoId && e.status === 'Publicado').length;
}
function progresso(p, episodios) {
  const n = publicados(p.id, episodios);
  const meta = Math.max(1, Number(p.metaValidacao) || 12);
  return { n, meta, pct: Math.min(100, Math.round((n / meta) * 100)) };
}
function barra(pct) {
  return `<div class="progresso ${pct >= 100 ? 'completo' : ''}"><div style="width:${pct}%"></div></div>`;
}

// ---------- Banco ----------
const db = await abrirBanco(SLUG, 1, {
  1: (idb) => {
    for (const loja of ['projetos', 'rotinas', 'episodios', 'checks']) {
      idb.createObjectStore(loja, { keyPath: 'id' });
    }
    idb.createObjectStore('meta', { keyPath: 'chave' });
  },
});

async function carregar() {
  const [projetos, rotinas, episodios, checks] = await Promise.all([
    db.all('projetos'), db.all('rotinas'), db.all('episodios'), db.all('checks'),
  ]);
  projetos.sort((a, b) => a.id.localeCompare(b.id));
  rotinas.sort((a, b) => a.id.localeCompare(b.id));
  episodios.sort((a, b) => b.id.localeCompare(a.id));
  checks.sort((a, b) => b.dataHora.localeCompare(a.dataHora));
  return { projetos, rotinas, episodios, checks };
}

async function semearSePreciso() {
  const marcado = await db.get('meta', 'semeado');
  if (marcado) return;
  const projetos = await db.all('projetos');
  if (projetos.length === 0) {
    const hoje = hojeISO();
    const rot = (id, tarefa, etapa, tipo, diaSemana, ocorrenciaMes = 'Toda Semana') =>
      ({ tipo: 'put', loja: 'rotinas', valor: { id, projetoId: 'PROJ-01', tarefa, etapa, tipo, diaSemana, ocorrenciaMes, ultimoCheck: '' } });
    await db.lote([
      { tipo: 'put', loja: 'projetos', valor: {
        id: 'PROJ-01', nomeCanal: 'Historia Infografica (EN)', nicho: 'História / infográficos',
        dataInicio: hoje, metaValidacao: 12, status: 'Em Validação' } },
      rot('ROT-01', 'Pesquisar fontes e escrever o roteiro', 'Pesquisa & Fontes', 'Semanal', 'Segunda'),
      rot('ROT-02', 'Gerar as cenas no Claude Code', 'Animacao Claude Code', 'Semanal', 'Quarta'),
      rot('ROT-03', 'Renderizar 1 vídeo longo + 3 Shorts', 'Render & Shorts', 'Semanal', 'Sexta'),
      rot('ROT-04', 'Revisar métricas e planejar a pauta do mês', 'Publicacao & SEO', 'Mensal_Dia_Semana', 'Sexta', '1a Semana do Mes'),
      { tipo: 'put', loja: 'episodios', valor: {
        id: 'EP-01', projetoId: 'PROJ-01', tituloTema: 'Mansa Musa - Economy Crash',
        fontesVerificadas: false, roteiroTtsOk: false, animacao16x9Ok: false,
        shortsGerados: 0, status: 'Em Producao', dataPublicacao: '' } },
    ]);
  }
  await db.put('meta', { chave: 'semeado', valor: true });
}

await semearSePreciso();
iniciarPWA();

// ---------- Estado da interface ----------
const tela = document.getElementById('tela');
let aba = 'hoje';
let projetoAberto = null;           // id do projeto aberto na aba Projetos
const filtroProd = { projeto: '', status: 'ativos' };
let filtroHist = '';

// ---------- Telas ----------
const telas = {
  async hoje() {
    const { projetos, rotinas, episodios, checks } = await carregar();
    const agora = new Date();
    const dataTxt = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    const seq = calcularSequencia(checks, agora);
    const feitosHoje = checks.filter((c) => hojeISO(new Date(c.dataHora)) === hojeISO(agora)).length;

    let html = `<p class="data-hoje">${esc(dataTxt)}</p><h1>Hoje</h1>
      <div class="cartao sequencia">
        <div class="num">🔥 ${seq}</div>
        <div><b>${seq === 1 ? 'dia seguido' : 'dias seguidos'}</b><br>
        <span class="suave pequeno">${feitosHoje ? `${feitosHoje} concluída(s) hoje` : 'Conclua uma rotina hoje para manter a sequência'}</span></div>
      </div>`;

    if (!projetos.length) {
      return (tela.innerHTML = html + `<p class="vazio">Nenhum projeto ainda.<br>Crie um na aba <b>Projetos</b>.</p>`);
    }

    let total = 0;
    for (const p of projetos) {
      if (p.status === 'Pausado') continue;
      const pendentes = rotinas.filter((r) => r.projetoId === p.id && fazerHoje(r, agora));
      if (!pendentes.length) continue;
      total += pendentes.length;
      const pr = progresso(p, episodios);
      html += `<div class="grupo-topo"><h2>${esc(p.nomeCanal)}</h2><span class="suave pequeno">${pr.n}/${pr.meta} vídeos</span></div>${barra(pr.pct)}`;
      html += pendentes.map((r) => `
        <div class="cartao rotina" data-id="${esc(r.id)}">
          <div class="info">
            <h3>${esc(r.tarefa)}</h3>
            <span class="etiqueta">${esc(rotuloDe(ETAPAS, r.etapa))}</span>
            <span class="suave pequeno">· ${esc(descreverFrequencia(r))}</span>
          </div>
          <button class="primario concluir" data-acao="concluir" data-id="${esc(r.id)}">Concluir</button>
        </div>`).join('');
    }
    if (!total) html += `<p class="vazio">Tudo feito hoje ✅</p>`;
    tela.innerHTML = html;
  },

  async producao() {
    const { projetos, episodios } = await carregar();
    const nomeProj = Object.fromEntries(projetos.map((p) => [p.id, p.nomeCanal]));
    const lista = episodios.filter((e) =>
      (!filtroProd.projeto || e.projetoId === filtroProd.projeto) &&
      (filtroProd.status === '' ||
        (filtroProd.status === 'ativos' ? e.status !== 'Publicado' : e.status === filtroProd.status)));

    const opProj = [`<option value="">Todos os projetos</option>`]
      .concat(projetos.map((p) => `<option value="${esc(p.id)}" ${p.id === filtroProd.projeto ? 'selected' : ''}>${esc(p.nomeCanal)}</option>`));
    const opSt = [['ativos', 'Não publicados'], ['', 'Todos os status'], ...STATUS_EP.map((s) => [s.valor, s.rotulo])]
      .map(([v, r]) => `<option value="${esc(v)}" ${v === filtroProd.status ? 'selected' : ''}>${esc(r)}</option>`);

    const check = (e, campo, rotulo) =>
      `<label class="check"><input type="checkbox" data-acao="etapa-ep" data-id="${esc(e.id)}" data-campo="${campo}" ${e[campo] ? 'checked' : ''}>${rotulo}</label>`;

    tela.innerHTML = `<h1>Produção</h1>
      <div class="filtros">
        <select data-acao="filtro-proj" aria-label="Projeto">${opProj.join('')}</select>
        <select data-acao="filtro-status" aria-label="Status">${opSt.join('')}</select>
      </div>
      ${lista.map((e) => `
        <div class="cartao ep">
          <h3 data-acao="editar-ep" data-id="${esc(e.id)}">${esc(e.id)} · ${esc(e.tituloTema || '(sem título)')} ✏️</h3>
          <div class="linha"><span class="etiqueta ${classeStatus(e.status)}">${esc(rotuloDe(STATUS_EP, e.status))}</span>
            <span class="suave pequeno">${esc(nomeProj[e.projetoId] || '(projeto excluído)')}</span></div>
          <div class="etapas">
            ${check(e, 'fontesVerificadas', 'Fontes verificadas')}
            ${check(e, 'roteiroTtsOk', 'Roteiro + TTS ok')}
            ${check(e, 'animacao16x9Ok', 'Animação 16:9 ok')}
          </div>
          <div class="shorts">
            <span style="flex:1">Shorts gerados</span>
            <button data-acao="shorts" data-id="${esc(e.id)}" data-delta="-1" aria-label="Menos um Short">−</button>
            <span class="n">${e.shortsGerados || 0}/3</span>
            <button data-acao="shorts" data-id="${esc(e.id)}" data-delta="1" aria-label="Mais um Short">+</button>
          </div>
          <select data-acao="status-ep" data-id="${esc(e.id)}" aria-label="Status do episódio">
            ${STATUS_EP.map((s) => `<option value="${s.valor}" ${s.valor === e.status ? 'selected' : ''}>${s.rotulo}</option>`).join('')}
          </select>
          ${e.status === 'Publicado' && e.dataPublicacao ? `<p class="suave pequeno" style="margin-top:8px">Publicado em ${dataBR(e.dataPublicacao)}</p>` : ''}
        </div>`).join('') || `<p class="vazio">Nenhum episódio aqui.<br>Toque em + para criar.</p>`}
      <button class="fab" data-acao="novo-ep" aria-label="Novo episódio">+</button>`;
  },

  async projetos() {
    const { projetos, rotinas, episodios } = await carregar();
    const p = projetoAberto && projetos.find((x) => x.id === projetoAberto);
    if (p) return detalheProjeto(p, rotinas, episodios);
    projetoAberto = null;

    tela.innerHTML = `<h1>Projetos</h1>
      ${projetos.map((p) => {
        const pr = progresso(p, episodios);
        const nRot = rotinas.filter((r) => r.projetoId === p.id).length;
        return `
        <div class="cartao toque" data-acao="abrir-proj" data-id="${esc(p.id)}">
          <div class="linha" style="justify-content:space-between">
            <h3>${esc(p.nomeCanal)}</h3><span class="etiqueta ${classeStatus(p.status)}">${esc(p.status)}</span>
          </div>
          ${p.nicho ? `<p class="suave pequeno">${esc(p.nicho)}</p>` : ''}
          <p class="pequeno" style="margin:8px 0 6px"><b>${pr.n} de ${pr.meta}</b> vídeos publicados · ${pr.pct}%</p>
          ${barra(pr.pct)}
          <p class="suave pequeno" style="margin-top:8px">${esc(p.id)} · início ${dataBR(p.dataInicio)} · ${nRot} rotina(s) ›</p>
        </div>`;
      }).join('') || `<p class="vazio">Nenhum projeto ainda.<br>Toque em + para criar.</p>`}
      <button class="fab" data-acao="novo-proj" aria-label="Novo projeto">+</button>`;
  },

  async historico() {
    const { projetos, rotinas, checks } = await carregar();
    const nomeProj = Object.fromEntries(projetos.map((p) => [p.id, p.nomeCanal]));
    const tarefa = Object.fromEntries(rotinas.map((r) => [r.id, r.tarefa]));
    const lista = checks.filter((c) => !filtroHist || c.projetoId === filtroHist);

    // Agrupa por semana (segunda a domingo).
    const semanas = new Map();
    for (const c of lista) {
      const d = new Date(c.dataHora);
      const seg = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7), 12);
      const k = hojeISO(seg);
      if (!semanas.has(k)) semanas.set(k, []);
      semanas.get(k).push(c);
    }

    const opProj = [`<option value="">Todos os projetos</option>`]
      .concat(projetos.map((p) => `<option value="${esc(p.id)}" ${p.id === filtroHist ? 'selected' : ''}>${esc(p.nomeCanal)}</option>`));

    let html = `<h1>Histórico</h1>
      <div class="filtros"><select data-acao="filtro-hist" aria-label="Projeto">${opProj.join('')}</select></div>`;
    if (!lista.length) html += `<p class="vazio">Nenhuma rotina concluída ainda.</p>`;
    for (const [k, itens] of semanas) {
      const ini = dataLocal(k);
      const fim = new Date(ini); fim.setDate(fim.getDate() + 6);
      const f = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      html += `<div class="semana-topo"><span>Semana ${f(ini)} – ${f(fim)}</span><span>${itens.length} concluída(s)</span></div>`;
      html += itens.map((c) => {
        const d = new Date(c.dataHora);
        return `
        <div class="cartao check-item toque" data-acao="editar-check" data-id="${esc(c.id)}">
          <div class="quando">${d.toLocaleDateString('pt-BR', { weekday: 'short' })} ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}<br>${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
          <div style="flex:1;min-width:0">
            <b>${esc(tarefa[c.rotinaId] || c.tarefa || '(rotina excluída)')}</b>
            <div class="suave pequeno">${esc(nomeProj[c.projetoId] || '(projeto excluído)')}</div>
            ${c.observacao ? `<div class="obs">${esc(c.observacao)}</div>` : ''}
          </div>
        </div>`;
      }).join('');
    }
    tela.innerHTML = html;
  },

  async ajustes() {
    const { projetos, rotinas, episodios, checks } = await carregar();
    const persistente = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
    tela.innerHTML = `<h1>Ajustes</h1>
      <div class="cartao">
        <h3>Backup</h3>
        <p class="suave pequeno">Os dados ficam só neste aparelho. Se o app for removido da tela de início, eles somem: exporte um backup de vez em quando (ex.: salve no iCloud Drive).</p>
        <button class="largo primario" data-acao="exportar">Exportar backup (JSON)</button>
        <div style="height:10px"></div>
        <button class="largo" data-acao="importar">Importar backup</button>
      </div>
      <div class="cartao">
        <h3>Dados</h3>
        <p class="suave pequeno">${projetos.length} projeto(s) · ${rotinas.length} rotina(s) · ${episodios.length} episódio(s) · ${checks.length} registro(s) no histórico</p>
        <p class="suave pequeno">Armazenamento persistente: ${persistente ? 'sim ✅' : 'não confirmado pelo navegador'}</p>
        <button class="largo perigo" data-acao="apagar-tudo">Apagar tudo</button>
      </div>
      <p class="suave pequeno" style="text-align:center">Rotinas · ${SLUG} · banco v${db.versao}</p>`;
  },
};

function detalheProjeto(p, rotinas, episodios) {
  const pr = progresso(p, episodios);
  const minhas = rotinas.filter((r) => r.projetoId === p.id);
  tela.innerHTML = `
    <button class="fantasma voltar" data-acao="voltar-proj">‹ Projetos</button>
    <h1>${esc(p.nomeCanal)}</h1>
    <div class="cartao">
      <div class="linha" style="justify-content:space-between">
        <span class="etiqueta ${classeStatus(p.status)}">${esc(p.status)}</span>
        <span class="suave pequeno">${esc(p.id)}</span>
      </div>
      ${p.nicho ? `<p style="margin-top:8px">${esc(p.nicho)}</p>` : ''}
      <p class="pequeno" style="margin:8px 0 6px"><b>${pr.n} de ${pr.meta}</b> vídeos publicados · ${pr.pct}%</p>
      ${barra(pr.pct)}
      <p class="suave pequeno" style="margin-top:8px">Início em ${dataBR(p.dataInicio)}</p>
      <button class="largo" data-acao="editar-proj" data-id="${esc(p.id)}">Editar projeto</button>
    </div>
    <h2>Rotinas</h2>
    ${minhas.map((r) => `
      <div class="cartao toque" data-acao="editar-rot" data-id="${esc(r.id)}">
        <h3>${esc(r.tarefa)}</h3>
        <div class="linha"><span class="etiqueta">${esc(rotuloDe(ETAPAS, r.etapa))}</span>
        <span class="suave pequeno">${esc(descreverFrequencia(r))}</span></div>
        <p class="suave pequeno" style="margin-top:6px">${esc(r.id)} · última vez: ${r.ultimoCheck ? dataBR(r.ultimoCheck) : 'nunca'}</p>
      </div>`).join('') || `<p class="suave">Nenhuma rotina neste projeto.</p>`}
    <button class="fab" data-acao="nova-rot" aria-label="Nova rotina">+</button>`;
}

// ---------- Formulários ----------
function camposProjeto(p = {}) {
  return [
    { nome: 'nomeCanal', rotulo: 'Nome do canal', valor: p.nomeCanal, obrigatorio: true },
    { nome: 'nicho', rotulo: 'Nicho', valor: p.nicho },
    { nome: 'dataInicio', rotulo: 'Data de início', tipo: 'date', valor: p.dataInicio || hojeISO() },
    { nome: 'metaValidacao', rotulo: 'Meta de validação (vídeos publicados)', tipo: 'number', min: 1, valor: p.metaValidacao ?? 12, obrigatorio: true },
    { nome: 'status', rotulo: 'Status', tipo: 'select', opcoes: STATUS_PROJ, valor: p.status || 'Em Validação' },
  ];
}

function camposRotina(r = {}) {
  return [
    { nome: 'tarefa', rotulo: 'Tarefa', valor: r.tarefa, obrigatorio: true },
    { nome: 'etapa', rotulo: 'Etapa', tipo: 'select', opcoes: ETAPAS, valor: r.etapa || ETAPAS[0].valor },
    { nome: 'tipo', rotulo: 'Frequência', tipo: 'select', opcoes: TIPOS, valor: r.tipo || 'Semanal' },
    { nome: 'diaSemana', rotulo: 'Dia da semana', tipo: 'select', valor: r.diaSemana || 'Segunda',
      opcoes: DIAS.map((d) => ({ valor: d, rotulo: rotuloDia(d) })), mostrarSe: (v) => v.tipo !== 'Diaria' },
    { nome: 'ocorrenciaMes', rotulo: 'Em qual semana do mês', tipo: 'select', valor: r.ocorrenciaMes || 'Toda Semana',
      opcoes: OCORRENCIAS.map((o) => ({ valor: o, rotulo: OCORR_ROTULO(o) })), mostrarSe: (v) => v.tipo === 'Mensal_Dia_Semana' },
  ];
}

function normalizarRotina(v) {
  if (v.tipo === 'Diaria') { v.diaSemana = 'Todos'; v.ocorrenciaMes = 'Toda Semana'; }
  if (v.tipo === 'Semanal') v.ocorrenciaMes = 'Toda Semana';
  return v;
}

function camposEpisodio(e = {}, projetos) {
  const campos = [
    { nome: 'projetoId', rotulo: 'Projeto', tipo: 'select', valor: e.projetoId || filtroProd.projeto || projetos[0]?.id,
      opcoes: projetos.map((p) => ({ valor: p.id, rotulo: p.nomeCanal })) },
    { nome: 'tituloTema', rotulo: 'Título / tema', valor: e.tituloTema, obrigatorio: true },
    { nome: 'status', rotulo: 'Status', tipo: 'select', opcoes: STATUS_EP, valor: e.status || 'Ideia' },
  ];
  if (e.id) {
    campos.push(
      { nome: 'fontesVerificadas', rotulo: 'Fontes verificadas', tipo: 'checkbox', valor: e.fontesVerificadas },
      { nome: 'roteiroTtsOk', rotulo: 'Roteiro + TTS ok', tipo: 'checkbox', valor: e.roteiroTtsOk },
      { nome: 'animacao16x9Ok', rotulo: 'Animação 16:9 ok', tipo: 'checkbox', valor: e.animacao16x9Ok },
      { nome: 'shortsGerados', rotulo: 'Shorts gerados (0–3)', tipo: 'number', min: 0, max: 3, valor: e.shortsGerados || 0 },
      { nome: 'dataPublicacao', rotulo: 'Data de publicação', tipo: 'date', valor: e.dataPublicacao },
    );
  }
  return campos;
}

// Ao marcar Publicado, preenche a data com hoje (se vazia) e comemora o progresso.
async function salvarEpisodio(e, statusAnterior) {
  if (e.status === 'Publicado' && !e.dataPublicacao) e.dataPublicacao = hojeISO();
  e.shortsGerados = Math.max(0, Math.min(3, Number(e.shortsGerados) || 0));
  await db.put('episodios', e);
  if (e.status === 'Publicado' && statusAnterior !== 'Publicado') {
    const p = await db.get('projetos', e.projetoId);
    if (p) {
      const pr = progresso(p, await db.all('episodios'));
      toast(pr.n >= pr.meta ? `🎉 Meta atingida: ${pr.n}/${pr.meta} vídeos!` : `Publicado! ${pr.n}/${pr.meta} rumo à meta`);
    }
  }
}

// ---------- Ações ----------
const acoes = {
  async concluir(id, botao) {
    const r = await db.get('rotinas', id);
    if (!r) return;
    const anterior = r.ultimoCheck || '';
    const check = { id: crypto.randomUUID(), dataHora: new Date().toISOString(), rotinaId: r.id,
      projetoId: r.projetoId, tarefa: r.tarefa, observacao: '' };
    await db.lote([
      { tipo: 'put', loja: 'rotinas', valor: { ...r, ultimoCheck: hojeISO() } },
      { tipo: 'put', loja: 'checks', valor: check },
    ]);
    const cartao = botao.closest('.rotina');
    if (navigator.vibrate) navigator.vibrate(15);
    cartao.classList.add('saindo');
    setTimeout(() => { if (aba === 'hoje') render(); }, 320);
    toast(`Concluída: ${r.tarefa}`, {
      acao: 'Desfazer', ms: 5000,
      aoClicar: async () => {
        const atual = await db.get('rotinas', id);
        await db.lote([
          ...(atual ? [{ tipo: 'put', loja: 'rotinas', valor: { ...atual, ultimoCheck: anterior } }] : []),
          { tipo: 'delete', loja: 'checks', chave: check.id },
        ]);
        render();
      },
    });
  },

  async 'abrir-proj'(id) { projetoAberto = id; render(); window.scrollTo(0, 0); },
  async 'voltar-proj'() { projetoAberto = null; render(); },

  async 'novo-proj'() {
    const r = await formulario({ titulo: 'Novo projeto', campos: camposProjeto(), salvar: 'Criar' });
    if (!r) return;
    const id = proximoId(await db.all('projetos'), 'PROJ');
    await db.put('projetos', { id, ...r.valores });
    projetoAberto = id;
    render();
  },

  async 'editar-proj'(id) {
    const p = await db.get('projetos', id);
    const r = await formulario({ titulo: 'Editar projeto', campos: camposProjeto(p), excluir: 'Excluir projeto' });
    if (!r) return;
    if (r.acao === 'excluir') {
      const ok = await confirmar(`Excluir "${p.nomeCanal}" junto com as rotinas e os episódios dele? O histórico de checks é mantido.`,
        { titulo: 'Excluir projeto', ok: 'Excluir', perigo: true });
      if (!ok) return;
      const [rots, eps] = await Promise.all([db.all('rotinas'), db.all('episodios')]);
      await db.lote([
        { tipo: 'delete', loja: 'projetos', chave: id },
        ...rots.filter((x) => x.projetoId === id).map((x) => ({ tipo: 'delete', loja: 'rotinas', chave: x.id })),
        ...eps.filter((x) => x.projetoId === id).map((x) => ({ tipo: 'delete', loja: 'episodios', chave: x.id })),
      ]);
      projetoAberto = null;
      toast('Projeto excluído');
    } else {
      await db.put('projetos', { ...p, ...r.valores });
    }
    render();
  },

  async 'nova-rot'() {
    const r = await formulario({ titulo: 'Nova rotina', campos: camposRotina(), salvar: 'Criar' });
    if (!r) return;
    const id = proximoId(await db.all('rotinas'), 'ROT');
    await db.put('rotinas', { id, projetoId: projetoAberto, ultimoCheck: '', ...normalizarRotina(r.valores) });
    render();
  },

  async 'editar-rot'(id) {
    const rot = await db.get('rotinas', id);
    const r = await formulario({ titulo: 'Editar rotina', campos: camposRotina(rot), excluir: 'Excluir rotina' });
    if (!r) return;
    if (r.acao === 'excluir') {
      if (!(await confirmar(`Excluir a rotina "${rot.tarefa}"? O histórico dela é mantido.`, { ok: 'Excluir', perigo: true }))) return;
      await db.delete('rotinas', id);
    } else {
      await db.put('rotinas', { ...rot, ...normalizarRotina(r.valores) });
    }
    render();
  },

  async 'novo-ep'() {
    const projetos = (await carregar()).projetos;
    if (!projetos.length) return avisar('Crie um projeto primeiro, na aba Projetos.');
    const r = await formulario({ titulo: 'Novo episódio', campos: camposEpisodio({}, projetos), salvar: 'Criar' });
    if (!r) return;
    const id = proximoId(await db.all('episodios'), 'EP');
    await salvarEpisodio({ id, fontesVerificadas: false, roteiroTtsOk: false, animacao16x9Ok: false,
      shortsGerados: 0, dataPublicacao: '', ...r.valores }, null);
    render();
  },

  async 'editar-ep'(id) {
    const e = await db.get('episodios', id);
    const projetos = (await carregar()).projetos;
    const r = await formulario({ titulo: `Episódio ${e.id}`, campos: camposEpisodio(e, projetos), excluir: 'Excluir episódio' });
    if (!r) return;
    if (r.acao === 'excluir') {
      if (!(await confirmar(`Excluir o episódio "${e.tituloTema}"?`, { ok: 'Excluir', perigo: true }))) return;
      await db.delete('episodios', id);
    } else {
      await salvarEpisodio({ ...e, ...r.valores }, e.status);
    }
    render();
  },

  async shorts(id, botao) {
    const e = await db.get('episodios', id);
    e.shortsGerados = (e.shortsGerados || 0) + Number(botao.dataset.delta);
    await salvarEpisodio(e, e.status);
    render();
  },

  async 'editar-check'(id) {
    const c = await db.get('checks', id);
    const r = await formulario({
      titulo: 'Registro do histórico',
      campos: [{ nome: 'observacao', rotulo: 'Observação', tipo: 'textarea', valor: c.observacao }],
      excluir: 'Excluir registro',
    });
    if (!r) return;
    if (r.acao === 'excluir') {
      if (!(await confirmar('Excluir este registro do histórico?', { ok: 'Excluir', perigo: true }))) return;
      await db.delete('checks', id);
      // Se era a conclusão que marcava a rotina como feita, recalcula o ultimoCheck.
      const rot = await db.get('rotinas', c.rotinaId);
      if (rot && rot.ultimoCheck === hojeISO(new Date(c.dataHora))) {
        const restantes = (await db.all('checks')).filter((x) => x.rotinaId === rot.id)
          .map((x) => hojeISO(new Date(x.dataHora))).sort();
        await db.put('rotinas', { ...rot, ultimoCheck: restantes.pop() || '' });
      }
    } else {
      await db.put('checks', { ...c, observacao: r.valores.observacao });
    }
    render();
  },

  async exportar() {
    const r = await exportarBackup(db);
    if (r === 'baixado') toast('Backup baixado');
  },

  async importar() {
    const arq = await escolherArquivo();
    if (!arq) return;
    try {
      const backup = await lerBackup(arq, db);
      const n = (backup.dados.projetos || []).length;
      const ok = await confirmar(`O backup tem ${n} projeto(s). Importar substitui TODOS os dados atuais.`,
        { titulo: 'Importar backup', ok: 'Importar', perigo: true });
      if (!ok) return;
      await db.restaurar(backup.dados);
      await db.put('meta', { chave: 'semeado', valor: true });
      projetoAberto = null;
      toast('Backup importado ✅');
      render();
    } catch (e) {
      avisar(e.message, 'Não foi possível importar');
    }
  },

  async 'apagar-tudo'() {
    if (!(await confirmar('Isso apaga todos os projetos, rotinas, episódios e o histórico deste aparelho. Exporte um backup antes, se quiser guardar.',
      { titulo: 'Apagar tudo?', ok: 'Continuar', perigo: true }))) return;
    if (!(await confirmar('Tem certeza mesmo? Não dá para desfazer.', { titulo: 'Última confirmação', ok: 'Apagar tudo', perigo: true }))) return;
    await db.apagarTudo();
    await db.put('meta', { chave: 'semeado', valor: true }); // não recria os exemplos
    projetoAberto = null;
    toast('Tudo apagado');
    render();
  },
};

// ---------- Eventos ----------
// Fila: cada ação espera a anterior terminar (evita uma gravação sobrescrever outra
// quando dois toques acontecem quase juntos).
let fila = Promise.resolve();
const emFila = (fn) => (fila = fila.then(fn).catch((e) => avisar(e.message || String(e), 'Erro')));

tela.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-acao]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const f = acoes[el.dataset.acao];
  if (f) emFila(() => f(el.dataset.id, el));
});

tela.addEventListener('change', (ev) => emFila(async () => {
  const el = ev.target;
  {
    switch (el.dataset.acao) {
      case 'filtro-proj': filtroProd.projeto = el.value; return render();
      case 'filtro-status': filtroProd.status = el.value; return render();
      case 'filtro-hist': filtroHist = el.value; return render();
      case 'etapa-ep': {
        const e = await db.get('episodios', el.dataset.id);
        e[el.dataset.campo] = el.checked;
        return db.put('episodios', e);
      }
      case 'status-ep': {
        const e = await db.get('episodios', el.dataset.id);
        const anterior = e.status;
        e.status = el.value;
        await salvarEpisodio(e, anterior);
        return render();
      }
    }
  }
}));

document.querySelector('nav.abas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-aba]');
  if (!b) return;
  if (b.dataset.aba === aba && aba === 'projetos') projetoAberto = null; // tocar de novo volta à lista
  aba = b.dataset.aba;
  render();
  window.scrollTo(0, 0);
});

// Ao voltar para o app (ex.: no dia seguinte), atualiza a tela.
let diaRenderizado = hojeISO();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (aba === 'hoje' || diaRenderizado !== hojeISO())) render();
});

function render() {
  diaRenderizado = hojeISO();
  document.querySelectorAll('nav.abas [data-aba]').forEach((b) =>
    b.setAttribute('aria-current', b.dataset.aba === aba ? 'page' : 'false'));
  return telas[aba]().catch((e) => {
    console.error(e);
    tela.innerHTML = `<p class="vazio">Erro: ${esc(e.message)}</p>`;
  });
}

render();
