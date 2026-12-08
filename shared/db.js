// shared/db.js — wrapper simples de IndexedDB.
//
// Uso:
//   import { abrirBanco } from '../../shared/db.js';
//   const db = await abrirBanco('meu-app', 1, {
//     1: (idb) => { idb.createObjectStore('itens', { keyPath: 'id' }); },
//     // 2: (idb, tx) => { ...migração da versão 1 para 2... }
//   });
//   await db.put('itens', { id: crypto.randomUUID(), nome: 'x' });
//   const todos = await db.all('itens');
//
// Migrações: cada chave é a versão do banco. Ao abrir com uma versão maior,
// rodam em ordem só as migrações que faltam (nunca apagam dados sozinhas).

function req(r) {
  return new Promise((ok, erro) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

function fim(tx) {
  return new Promise((ok, erro) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => erro(tx.error);
    tx.onabort = () => erro(tx.error || new Error('Transação cancelada'));
  });
}

export function abrirBanco(nome, versao, migracoes = {}) {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(nome, versao);
    r.onupgradeneeded = (ev) => {
      const idb = r.result;
      const tx = r.transaction;
      for (let v = ev.oldVersion + 1; v <= versao; v++) {
        if (migracoes[v]) migracoes[v](idb, tx);
      }
    };
    r.onsuccess = () => {
      const idb = r.result;
      // Se outra aba abrir uma versão nova, fecha esta conexão para não travar.
      idb.onversionchange = () => idb.close();
      ok(new Banco(idb, nome, versao));
    };
    r.onerror = () => erro(r.error);
    r.onblocked = () => erro(new Error('Banco bloqueado: feche outras abas do app.'));
  });
}

export class Banco {
  constructor(idb, nome, versao) {
    this.idb = idb;
    this.nome = nome;
    this.versao = versao;
  }

  get lojas() {
    return Array.from(this.idb.objectStoreNames);
  }

  async get(loja, chave) {
    const tx = this.idb.transaction(loja, 'readonly');
    return req(tx.objectStore(loja).get(chave));
  }

  async all(loja) {
    const tx = this.idb.transaction(loja, 'readonly');
    return req(tx.objectStore(loja).getAll());
  }

  async put(loja, valor) {
    const tx = this.idb.transaction(loja, 'readwrite');
    tx.objectStore(loja).put(valor);
    await fim(tx);
    return valor;
  }

  async delete(loja, chave) {
    const tx = this.idb.transaction(loja, 'readwrite');
    tx.objectStore(loja).delete(chave);
    await fim(tx);
  }

  async clear(loja) {
    const tx = this.idb.transaction(loja, 'readwrite');
    tx.objectStore(loja).clear();
    await fim(tx);
  }

  // Várias operações numa transação só (tudo ou nada).
  // ops: [{ tipo: 'put' | 'delete' | 'clear', loja, valor?, chave? }]
  async lote(ops) {
    const lojas = [...new Set(ops.map((o) => o.loja))];
    if (!lojas.length) return;
    const tx = this.idb.transaction(lojas, 'readwrite');
    for (const o of ops) {
      const s = tx.objectStore(o.loja);
      if (o.tipo === 'put') s.put(o.valor);
      else if (o.tipo === 'delete') s.delete(o.chave);
      else if (o.tipo === 'clear') s.clear();
    }
    await fim(tx);
  }

  // Todo o conteúdo do banco: { loja: [registros] }
  async dump() {
    const dados = {};
    for (const loja of this.lojas) dados[loja] = await this.all(loja);
    return dados;
  }

  // Substitui todo o conteúdo pelas lojas presentes em `dados` (uma transação).
  async restaurar(dados) {
    const ops = [];
    for (const loja of this.lojas) {
      if (!Array.isArray(dados[loja])) continue;
      ops.push({ tipo: 'clear', loja });
      for (const valor of dados[loja]) ops.push({ tipo: 'put', loja, valor });
    }
    await this.lote(ops);
  }

  async apagarTudo() {
    await this.lote(this.lojas.map((loja) => ({ tipo: 'clear', loja })));
  }
}

// Data local do aparelho em YYYY-MM-DD (nunca use toISOString() para "hoje").
export function hojeISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Converte 'YYYY-MM-DD' para Date ao meio-dia local (evita problemas de fuso).
export function dataLocal(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12);
}
