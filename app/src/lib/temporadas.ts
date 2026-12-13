// Temporada = o ano da data da corrida.
//
// A tabela `stages` no Supabase nao tem coluna de temporada, e nao temos
// permissao de DDL nesse projeto para criar uma. Usar o ano da coluna `date`
// como temporada funciona porque o calendario do RKT vai de fevereiro a
// dezembro, sem virar o ano. Se um dia uma temporada atravessar o reveillon,
// ai sim vai precisar de uma coluna propria.

export const DIAS_DA_SEMANA = [
    'Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado',
];

/**
 * Converte 'YYYY-MM-DD' em Date local ao meio-dia. O meio-dia evita que o
 * fuso horario empurre a data para o dia anterior.
 */
export function dataLocal(iso: string | null | undefined): Date | null {
    if (!iso) return null;
    const [ano, mes, dia] = iso.split('-').map(Number);
    if (!ano || !mes || !dia) return null;
    return new Date(ano, mes - 1, dia, 12, 0, 0);
}

export function formatarBR(d: Date): string {
    const dia = String(d.getDate()).padStart(2, '0');
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    return `${dia}/${mes}/${d.getFullYear()}`;
}

export function paraISO(d: Date): string {
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

export function anoDaTemporada(iso: string | null | undefined): number | null {
    const d = dataLocal(iso);
    return d ? d.getFullYear() : null;
}

export function diaDaSemana(iso: string | null | undefined): string {
    const d = dataLocal(iso);
    return d ? DIAS_DA_SEMANA[d.getDay()] : '';
}

/**
 * Regra do treino: uma semana antes da corrida. Se a corrida cai no meio da
 * semana, o treino vai para o sabado imediatamente anterior a ela.
 * Devolve no formato DD/MM/AAAA, que e como o campo training_date e gravado.
 */
export function dataDoTreino(iso: string | null | undefined): string {
    const corrida = dataLocal(iso);
    if (!corrida) return '';
    const treino = new Date(corrida);
    if (corrida.getDay() === 6) {
        treino.setDate(treino.getDate() - 7);
    } else {
        // Anda para tras ate cair num sabado. O `do` garante que nunca para
        // no proprio dia da corrida.
        do {
            treino.setDate(treino.getDate() - 1);
        } while (treino.getDay() !== 6);
    }
    return formatarBR(treino);
}

/** Horario e periodo que o campeonato usa, deduzidos do dia da semana. */
export function padraoDoDia(iso: string | null | undefined): { time: string; period: string } {
    const d = dataLocal(iso);
    const fimDeSemana = !d || d.getDay() === 6 || d.getDay() === 0;
    return fimDeSemana
        ? { time: '08:00 às 12:00', period: 'Diurna' }
        : { time: '19:00 às 22:00', period: 'Noturna' };
}

/** Anos presentes na lista, do mais novo para o mais antigo. */
export function temporadasDisponiveis(etapas: { date: string }[]): number[] {
    const anos = new Set<number>();
    for (const e of etapas) {
        const ano = anoDaTemporada(e.date);
        if (ano) anos.add(ano);
    }
    return [...anos].sort((a, b) => b - a);
}

/**
 * Temporada corrente: a do proximo evento ainda por vir. Se o calendario
 * inteiro ja passou, cai na temporada mais recente que existe.
 */
export function temporadaCorrente(
    etapas: { date: string }[],
    hoje: Date = new Date(),
): number | null {
    const anos = temporadasDisponiveis(etapas);
    if (anos.length === 0) return null;

    const futuras = etapas
        .map(e => ({ ano: anoDaTemporada(e.date), d: dataLocal(e.date) }))
        .filter((e): e is { ano: number; d: Date } => !!e.ano && !!e.d && e.d >= hoje)
        .sort((a, b) => a.d.getTime() - b.d.getTime());

    return futuras.length > 0 ? futuras[0].ano : anos[0];
}
