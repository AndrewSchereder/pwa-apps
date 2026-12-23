// Lógica da calculadora, sem nada de tela (testável com: node teste.mjs).
// Um valor é { k: 't', v: segundos } (tempo) ou { k: 'n', v: número }.

const limpa = (n) => Number(n.toPrecision(14)); // tira ruído de ponto flutuante
const dois = (n) => String(n).padStart(2, '0');

export function numero(n, casas = 6) {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: casas }).replace(/^-(?=0$)/, '').replace('-', '−');
}

export const FORMATOS = ['tempo', 'horas decimais', 'minutos', 'segundos'];

export function formatar(val, fmt = 0) {
  if (val.k === 'n') return numero(val.v);
  if (fmt === 1) return numero(val.v / 3600, 4) + ' h';
  if (fmt === 2) return numero(val.v / 60, 4) + ' min';
  if (fmt === 3) return numero(val.v, 2) + ' s';
  const cent = Math.round(Math.abs(val.v) * 100);
  const seg = Math.floor(cent / 100);
  const fr = cent % 100;
  return (val.v < 0 && cent ? '−' : '') +
    `${dois(Math.floor(seg / 3600))}:${dois(Math.floor(seg / 60) % 60)}:${dois(seg % 60)}` +
    (fr ? ',' + dois(fr).replace(/0$/, '') : '');
}

// Devolve null quando a conta não existe (divisão por zero, tempo × tempo...).
export function calcular(a, op, b) {
  let r = null;
  if (op === '+' || op === '−') {
    if (a.k === b.k) r = { k: a.k, v: op === '+' ? a.v + b.v : a.v - b.v };
  } else if (op === '×') {
    if (!(a.k === 't' && b.k === 't')) r = { k: a.k === 't' || b.k === 't' ? 't' : 'n', v: a.v * b.v };
  } else if (op === '÷' && b.v !== 0) {
    if (a.k === b.k) r = { k: 'n', v: a.v / b.v };
    else if (a.k === 't') r = { k: 't', v: a.v / b.v };
  }
  if (!r || !Number.isFinite(r.v)) return null;
  r.v = limpa(r.v);
  return r;
}

// "130" -> ['', '1', '30'];  "1:5:0" -> ['1', '5', '0']
function campos(bruto) {
  if (bruto.includes(':')) {
    const p = bruto.split(':');
    while (p.length < 3) p.unshift('');
    return p;
  }
  return [bruto.slice(0, -4), bruto.slice(-4, -2), bruto.slice(-2)];
}

export class Calculadora {
  constructor(aoConcluir = () => {}) {
    this.aoConcluir = aoConcluir;
    this.limpar();
  }

  limpar() {
    this.bruto = '';     // o que está sendo digitado
    this.tipo = 't';     // como interpretar o que está sendo digitado
    this.atual = null;   // valor pronto (resultado, memória ou histórico)
    this.acum = null;    // lado esquerdo da conta
    this.op = null;
    this.conta = '';     // conta concluída, para a linha pequena
    this.fmt = 0;
    this.tocou = false;  // já digitou algo depois da operação?
    this.erro = false;
  }

  digitado() {
    if (this.tipo === 'n') return { k: 'n', v: Number(this.bruto.replace(',', '.')) || 0 };
    const [h, m, s] = campos(this.bruto).map(Number);
    return { k: 't', v: h * 3600 + m * 60 + s };
  }

  operando() {
    return this.bruto ? this.digitado() : this.atual;
  }

  valor() {
    return this.operando() ?? this.acum ?? { k: 't', v: 0 };
  }

  comecarEntrada() {
    if (this.erro) this.limpar();
    this.fmt = 0;
    this.tocou = true;
    if (this.atual) {
      this.atual = null;
      if (!this.op) { this.conta = ''; this.tipo = 't'; }
    }
  }

  digito(d) {
    this.comecarEntrada();
    const b = this.bruto;
    if (b === '0') { this.bruto = d; return; }
    if (this.tipo === 'n') {
      if (b.replace(',', '').length < 12) this.bruto += d;
    } else if (b.includes(':')) {
      if (b.split(':').at(-1).length < 2) this.bruto += d;
    } else if (b.length < 8) this.bruto += d;
  }

  separador() {
    this.comecarEntrada();
    const b = this.bruto;
    if (this.tipo === 'n') {
      if (!b.includes(',')) this.bruto = (b || '0') + ',';
    } else if (b.split(':').length < 3 && (b.includes(':') || b.length <= 4)) {
      this.bruto = (b || '0') + ':';
    }
  }

  apagar() {
    if (this.erro) this.limpar();
    this.bruto = this.bruto.slice(0, -1);
  }

  operador(op) {
    if (this.erro) return;
    const b = this.operando();
    if (this.op && b) {
      if (!this.resolver(b)) return;
      this.acum = this.atual;
    } else if (b || !this.acum) {
      this.acum = b ?? { k: 't', v: 0 };
    }
    this.op = op;
    this.bruto = '';
    this.atual = null;
    this.conta = '';
    this.fmt = 0;
    this.tocou = false;
    this.tipo = op === '×' || op === '÷' ? 'n' : this.acum.k;
  }

  igual() {
    if (this.erro || !this.op) return;
    const b = this.operando();
    if (b) this.resolver(b);
  }

  resolver(b) {
    const conta = `${formatar(this.acum)} ${this.op} ${formatar(b)}`;
    const r = calcular(this.acum, this.op, b);
    this.limpar();
    this.conta = conta + ' =';
    if (!r) { this.erro = true; return false; }
    this.atual = r;
    this.aoConcluir({ conta, res: r });
    return true;
  }

  alternar() {
    if (this.erro) return;
    if ((this.op === '×' || this.op === '÷') && !this.atual) {
      this.tipo = this.tipo === 'n' ? 't' : 'n';
      this.bruto = this.bruto.replace(/[:,]/g, '').slice(0, 8);
      return;
    }
    if (this.op) return;
    if (this.bruto) { this.atual = this.digitado(); this.bruto = ''; }
    if (this.atual?.k === 't') this.fmt = (this.fmt + 1) % FORMATOS.length;
  }

  // Traz um valor pronto (memória ou histórico) para a conta.
  usar(val) {
    if (this.erro) this.limpar();
    if (!this.op) this.conta = '';
    this.bruto = '';
    this.atual = { ...val };
    this.fmt = 0;
  }

  visor() {
    if (this.erro) return 'Erro';
    if (this.bruto) {
      if (this.tipo === 't') return campos(this.bruto).map((c) => c.padStart(2, '0')).join(':');
      const [i, f] = this.bruto.split(',');
      return numero(Number(i)) + (f === undefined ? '' : ',' + f);
    }
    // Depois da operação, o número continua no visor até digitar o próximo.
    if (this.op && !this.atual && this.tocou) return this.tipo === 'n' ? '0' : '00:00:00';
    return formatar(this.valor(), this.fmt);
  }

  linha() {
    return this.op ? `${formatar(this.acum)} ${this.op}` : this.conta;
  }

  // Tipo do que está no visor, para a etiqueta e a tecla do separador.
  modo() {
    if (this.erro) return '';
    if (this.atual) return this.atual.k === 'n' ? 'número' : FORMATOS[this.fmt];
    const nome = this.tipo === 'n' ? 'número' : 'tempo';
    return (this.op === '×' || this.op === '÷') && !this.tocou ? 'próximo: ' + nome : nome;
  }
}
