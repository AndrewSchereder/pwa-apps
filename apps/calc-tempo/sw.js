// Incrementar a VERSION a cada alteração no app.
const VERSION = 'calc-tempo-v5';
importScripts('../../shared/sw-base.js');
iniciarSW({
  versao: VERSION,
  arquivos: [
    './',
    './index.html',
    './app.js',
    './calc.js',
    './contador.js',
    './style.css',
    './manifest.webmanifest',
    './icons/icon.svg',
    './icons/icon-180.png',
    './icons/icon-192.png',
    '../../shared/db.js',
    '../../shared/backup.js',
  ],
});
