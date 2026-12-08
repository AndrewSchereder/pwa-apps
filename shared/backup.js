// shared/backup.js — exportar e importar todo o banco do app em JSON.
//
//   import { exportarBackup, escolherArquivo, lerBackup } from '../../shared/backup.js';
//   await exportarBackup(db);                 // abre o "Compartilhar" / baixa o arquivo
//   const arq = await escolherArquivo();      // abre o seletor de arquivos
//   const backup = await lerBackup(arq, db);  // valida (lança erro se inválido)
//   await db.restaurar(backup.dados);         // substitui tudo

import { hojeISO } from './db.js';

export async function montarBackup(db) {
  return {
    app: db.nome,
    versaoBanco: db.versao,
    exportadoEm: new Date().toISOString(),
    dados: await db.dump(),
  };
}

// No iPhone usa a folha de compartilhamento ("Salvar em Arquivos");
// se não der, baixa o arquivo normalmente.
export async function exportarBackup(db) {
  const backup = await montarBackup(db);
  const nomeArq = `${db.nome}-backup-${hojeISO()}.json`;
  const json = JSON.stringify(backup, null, 2);
  const arquivo = new File([json], nomeArq, { type: 'application/json' });

  if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: nomeArq });
      return 'compartilhado';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelado';
      // NotAllowedError etc.: cai para o download
    }
  }
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArq;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'baixado';
}

export function escolherArquivo(accept = 'application/json,.json') {
  return new Promise((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.onchange = () => {
      ok(input.files[0] || null);
      input.remove();
    };
    input.oncancel = () => {
      ok(null);
      input.remove();
    };
    document.body.appendChild(input);
    input.click();
  });
}

export async function lerBackup(arquivo, db) {
  let backup;
  try {
    backup = JSON.parse(await arquivo.text());
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (!backup || typeof backup.dados !== 'object') {
    throw new Error('Arquivo de backup inválido.');
  }
  if (backup.app !== db.nome) {
    throw new Error(`Este backup é do app "${backup.app}", não de "${db.nome}".`);
  }
  if (backup.versaoBanco > db.versao) {
    throw new Error('Backup feito numa versão mais nova do app. Atualize o app antes.');
  }
  return backup;
}
