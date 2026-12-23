// Contador de pessoas com visor de rodinhas, como os contadores manuais.
const MAX = 999999;
const $ = (id) => document.getElementById(id);
const semAnimacao = matchMedia('(prefers-reduced-motion: reduce)');

export const contagemOk = (n) => Number.isInteger(n) && n >= 0 && n <= MAX;

// aoMudar(total): salva. avisar(texto, rotulo, acao): aviso com botão.
export function criarContador(aoMudar, avisar) {
  let total = 0;

  function rolar(casa, novo, sentido) {
    const antigo = casa.dataset.d;
    if (antigo === novo) return;
    casa.dataset.d = novo;
    const fita = casa.firstChild;
    fita.getAnimations().forEach((a) => a.cancel());
    // A fita tem dois números empilhados; ela desliza de um para o outro.
    const [cima, baixo] = sentido > 0 ? [antigo, novo] : [novo, antigo];
    fita.children[0].textContent = cima;
    fita.children[1].textContent = baixo;
    const de = sentido > 0 ? '0%' : '-50%';
    const para = sentido > 0 ? '-50%' : '0%';
    fita.style.transform = `translateY(${para})`;
    if (!semAnimacao.matches) {
      fita.animate([{ transform: `translateY(${de})` }, { transform: `translateY(${para})` }],
        { duration: 130, easing: 'ease-out' });
    }
  }

  function desenhar(sentido) {
    const texto = String(total).padStart(4, '0');
    const visor = $('rodinhas');
    if (visor.children.length !== texto.length) {
      visor.replaceChildren(...[...texto].map((d) => {
        const casa = document.createElement('div');
        casa.className = 'casa';
        casa.dataset.d = d;
        casa.innerHTML = '<div class="fita"><span></span><span></span></div>';
        casa.firstChild.children[0].textContent = d;
        return casa;
      }));
      visor.style.setProperty('--casas', texto.length);
    } else [...texto].forEach((d, i) => rolar(visor.children[i], d, sentido));
    $('total').textContent = total;
    $('menos').disabled = $('zerar').disabled = total === 0;
  }

  function mudar(novo) {
    novo = Math.min(MAX, Math.max(0, novo));
    if (novo === total) return;
    const sentido = novo > total ? 1 : -1;
    total = novo;
    desenhar(sentido);
    aoMudar(total);
  }

  const somar = () => mudar(total + 1);
  const subtrair = () => mudar(total - 1);

  // O + conta no instante do toque: não perde toques rápidos nem se o dedo escorregar.
  $('mais').addEventListener('pointerdown', (e) => { if (e.button === 0) somar(); });
  // Teclado e VoiceOver geram click sem ponteiro (detail 0).
  $('mais').addEventListener('click', (e) => { if (e.detail === 0) somar(); });
  $('menos').addEventListener('click', subtrair);
  $('zerar').addEventListener('click', () => {
    const antes = total;
    mudar(0);
    // Soma em vez de substituir, para não perder o que foi contado depois de zerar.
    avisar(`Zerado (estava em ${antes})`, 'Desfazer', () => mudar(total + antes));
  });

  desenhar(1);
  return { somar, subtrair, mudar, total: () => total };
}
