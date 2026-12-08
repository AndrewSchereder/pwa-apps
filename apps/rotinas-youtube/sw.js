// Incrementar a VERSION a cada alteração no app.
const VERSION = 'rotinas-youtube-v1';
importScripts('../../shared/sw-base.js');
iniciarSW({
  versao: VERSION,
  arquivos: [
    './',
    './index.html',
    './app.js',
    './regras.js',
    './style.css',
    './manifest.webmanifest',
    './icons/icon-180.png',
    './icons/icon-192.png',
    '../../shared/ui.css',
    '../../shared/ui.js',
    '../../shared/db.js',
    '../../shared/backup.js',
  ],
});
