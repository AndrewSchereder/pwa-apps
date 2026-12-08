// Esqueleto de app. Troque SLUG, crie as lojas na migração 1 e implemente as telas.
import { abrirBanco } from '../../shared/db.js';
import { exportarBackup, escolherArquivo, lerBackup } from '../../shared/backup.js';
import { confirmar, avisar, toast, iniciarPWA } from '../../shared/ui.js';

const SLUG = 'novo-app';

const db = await abrirBanco(SLUG, 1, {
  1: (idb) => {
    idb.createObjectStore('itens', { keyPath: 'id' });
  },
});

iniciarPWA();

const tela = document.getElementById('tela');
let aba = 'inicio';

const telas = {
  async inicio() {
    const itens = await db.all('itens');
    tela.innerHTML = `<h1>Início</h1><p class="suave">${itens.length} itens salvos.</p>`;
  },
  async ajustes() {
    tela.innerHTML = `
      <h1>Ajustes</h1>
      <div class="cartao">
        <button class="largo primario" data-acao="exportar">Exportar backup (JSON)</button>
        <p></p>
        <button class="largo" data-acao="importar">Importar backup</button>
      </div>`;
  },
};

tela.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-acao]');
  if (!b) return;
  if (b.dataset.acao === 'exportar') {
    await exportarBackup(db);
  } else if (b.dataset.acao === 'importar') {
    const arq = await escolherArquivo();
    if (!arq) return;
    try {
      const backup = await lerBackup(arq, db);
      if (!(await confirmar('Isso substitui todos os dados atuais pelos do backup.', { ok: 'Importar', perigo: true }))) return;
      await db.restaurar(backup.dados);
      toast('Backup importado');
      render();
    } catch (e) {
      avisar(e.message, 'Erro');
    }
  }
});

document.querySelector('nav.abas').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-aba]');
  if (b) { aba = b.dataset.aba; render(); }
});

function render() {
  document.querySelectorAll('nav.abas [data-aba]').forEach((b) =>
    b.setAttribute('aria-current', b.dataset.aba === aba ? 'page' : 'false'));
  telas[aba]();
}
render();
