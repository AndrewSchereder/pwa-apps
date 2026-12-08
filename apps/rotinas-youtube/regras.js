// Regras puras do app (sem tela nem banco), fáceis de testar.
import { hojeISO } from '../../shared/db.js';

export const DIA_POR_GETDAY = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];
const DIA_ROTULO = { Todos: 'Todos os dias', Terca: 'Terça', Sabado: 'Sábado' };
export const rotuloDia = (d) => DIA_ROTULO[d] || d;

// Rotina deve aparecer hoje? (data local do aparelho)
export function fazerHoje(r, agora = new Date()) {
  if (r.ultimoCheck === hojeISO(agora)) return false;
  const dia = DIA_POR_GETDAY[agora.getDay()];
  const diaBate = r.diaSemana === 'Todos' || r.diaSemana === dia;
  if (r.tipo === 'Diaria') return true;
  if (r.tipo === 'Semanal') return diaBate;
  if (r.tipo === 'Mensal_Dia_Semana') {
    if (!diaBate) return false;
    if (!r.ocorrenciaMes || r.ocorrenciaMes === 'Toda Semana') return true;
    return parseInt(r.ocorrenciaMes, 10) === Math.ceil(agora.getDate() / 7);
  }
  return false;
}

export function descreverFrequencia(r) {
  if (r.tipo === 'Diaria' || r.diaSemana === 'Todos') {
    return r.tipo === 'Mensal_Dia_Semana' && r.ocorrenciaMes !== 'Toda Semana'
      ? `Todos os dias da ${r.ocorrenciaMes[0]}ª semana do mês`
      : 'Todo dia';
  }
  const nome = rotuloDia(r.diaSemana).toLowerCase();
  const masc = r.diaSemana === 'Sabado' || r.diaSemana === 'Domingo';
  if (r.tipo === 'Mensal_Dia_Semana' && r.ocorrenciaMes !== 'Toda Semana') {
    return `${r.ocorrenciaMes[0]}${masc ? 'º' : 'ª'} ${nome} do mês`;
  }
  return `${masc ? 'Todo' : 'Toda'} ${nome}`;
}

// Dias seguidos com pelo menos uma rotina concluída. Se hoje ainda não teve,
// conta a partir de ontem (a sequência só quebra depois de um dia inteiro sem nada).
export function calcularSequencia(checks, agora = new Date()) {
  const dias = new Set(checks.map((c) => hojeISO(new Date(c.dataHora))));
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 12);
  if (!dias.has(hojeISO(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (dias.has(hojeISO(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function proximoId(lista, prefixo) {
  const max = lista.reduce((m, x) => {
    const n = parseInt(String(x.id).split('-').pop(), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefixo}-${String(max + 1).padStart(2, '0')}`;
}
