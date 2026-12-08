// shared/ui.js — diálogos e avisos próprios (substituem alert/confirm/prompt)
// e utilidades comuns de PWA.

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Diálogo de confirmação. Retorna Promise<boolean>.
export function confirmar(mensagem, { titulo = 'Confirmar', ok = 'OK', cancelar = 'Cancelar', perigo = false } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.innerHTML = `
      <div class="dlg-corpo"><h2>${esc(titulo)}</h2><p>${esc(mensagem)}</p></div>
      <div class="dlg-acoes">
        ${cancelar ? `<button data-r="0">${esc(cancelar)}</button>` : ''}
        <button data-r="1" class="${perigo ? 'perigo' : 'primario'}">${esc(ok)}</button>
      </div>`;
    document.body.appendChild(d);
    let r = false;
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-r]');
      if (b) { r = b.dataset.r === '1'; d.close(); }
    });
    d.addEventListener('close', () => { d.remove(); resolve(r); });
    d.showModal();
  });
}

export function avisar(mensagem, titulo = 'Aviso') {
  return confirmar(mensagem, { titulo, cancelar: null });
}

// Aviso rápido no rodapé, com ação opcional (ex.: "Desfazer").
let toastAtual = null;
export function toast(mensagem, { acao, aoClicar, ms = 3000 } = {}) {
  if (toastAtual) toastAtual.fechar();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(mensagem)}</span>${acao ? `<button>${esc(acao)}</button>` : ''}`;
  document.body.appendChild(el);
  const t = setTimeout(() => fechar(), ms);
  function fechar() {
    clearTimeout(t);
    el.remove();
    if (toastAtual && toastAtual.el === el) toastAtual = null;
  }
  if (acao) el.querySelector('button').onclick = () => { fechar(); aoClicar && aoClicar(); };
  toastAtual = { el, fechar };
  return fechar;
}

// Formulário em diálogo.
// campos: [{ nome, rotulo, tipo: 'text'|'number'|'date'|'select'|'checkbox'|'textarea',
//            opcoes: [valor | {valor, rotulo}], valor, obrigatorio, min, max,
//            mostrarSe: (valores) => boolean }]
// Retorna Promise<{ acao: 'salvar', valores } | { acao: 'excluir' } | null>
export function formulario({ titulo, campos, salvar = 'Salvar', excluir = null }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    const html = campos.map((c) => {
      const id = `f-${c.nome}`;
      const req = c.obrigatorio ? 'required' : '';
      if (c.tipo === 'checkbox') {
        return `<label class="check" data-campo="${c.nome}"><input type="checkbox" id="${id}" name="${c.nome}" ${c.valor ? 'checked' : ''}>${esc(c.rotulo)}</label>`;
      }
      let input;
      if (c.tipo === 'select') {
        input = `<select id="${id}" name="${c.nome}" ${req}>${c.opcoes.map((o) => {
          const v = typeof o === 'object' ? o.valor : o;
          const r = typeof o === 'object' ? o.rotulo : o;
          return `<option value="${esc(v)}" ${String(v) === String(c.valor ?? '') ? 'selected' : ''}>${esc(r)}</option>`;
        }).join('')}</select>`;
      } else if (c.tipo === 'textarea') {
        input = `<textarea id="${id}" name="${c.nome}" ${req}>${esc(c.valor)}</textarea>`;
      } else {
        const extra = [c.min != null ? `min="${c.min}"` : '', c.max != null ? `max="${c.max}"` : '',
          c.tipo === 'number' ? 'inputmode="numeric"' : ''].join(' ');
        input = `<input id="${id}" name="${c.nome}" type="${c.tipo || 'text'}" value="${esc(c.valor)}" ${req} ${extra}>`;
      }
      return `<label class="campo" data-campo="${c.nome}"><span>${esc(c.rotulo)}</span>${input}</label>`;
    }).join('');

    d.innerHTML = `
      <form method="dialog">
        <div class="dlg-corpo"><h2>${esc(titulo)}</h2>${html}
          ${excluir ? `<button type="button" class="fantasma largo" data-excluir style="color:var(--perigo)">${esc(excluir)}</button>` : ''}
        </div>
        <div class="dlg-acoes">
          <button type="button" data-cancelar>Cancelar</button>
          <button type="submit" class="primario">${esc(salvar)}</button>
        </div>
      </form>`;
    document.body.appendChild(d);
    const form = d.querySelector('form');
    let resultado = null;

    const ler = () => {
      const v = {};
      for (const c of campos) {
        const el = form.elements[c.nome];
        if (c.tipo === 'checkbox') v[c.nome] = el.checked;
        else if (c.tipo === 'number') v[c.nome] = el.value === '' ? null : Number(el.value);
        else v[c.nome] = el.value.trim();
      }
      return v;
    };
    const atualizarVisiveis = () => {
      const v = ler();
      for (const c of campos) {
        if (!c.mostrarSe) continue;
        const vis = c.mostrarSe(v);
        const bloco = form.querySelector(`[data-campo="${c.nome}"]`);
        bloco.classList.toggle('oculto', !vis);
        const el = form.elements[c.nome];
        if (c.obrigatorio) el.required = vis;
      }
    };
    form.addEventListener('change', atualizarVisiveis);
    atualizarVisiveis();

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      if (!form.reportValidity()) return;
      resultado = { acao: 'salvar', valores: ler() };
      d.close();
    });
    d.querySelector('[data-cancelar]').onclick = () => d.close();
    const bExc = d.querySelector('[data-excluir]');
    if (bExc) bExc.onclick = () => { resultado = { acao: 'excluir' }; d.close(); };
    d.addEventListener('close', () => { d.remove(); resolve(resultado); });
    d.showModal();
  });
}

// Registra o service worker e pede armazenamento persistente (iOS pode apagar
// dados de sites pouco usados; persist() reduz esse risco).
export function iniciarPWA() {
  if ('serviceWorker' in navigator) {
    const registrar = () =>
      navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW:', e));
    // Com top-level await o "load" pode já ter acontecido: registra na hora.
    if (document.readyState === 'complete') registrar();
    else window.addEventListener('load', registrar);
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then((ja) => { if (!ja) navigator.storage.persist(); });
  }
}
