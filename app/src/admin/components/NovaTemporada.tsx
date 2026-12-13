import { useMemo, useState } from 'react';
import { X, Check, CalendarPlus, AlertTriangle } from 'lucide-react';
import { supabase, type Stage } from '../../lib/supabase';
import { dataDoTreino, diaDaSemana, padraoDoDia } from '../../lib/temporadas';

interface Props {
    anoSugerido: number;
    /** Etapas que ja existem no ano escolhido, so para avisar sobre duplicata. */
    etapasExistentesPorAno: Record<number, number>;
    onClose: () => void;
    onCriada: (novas: Stage[]) => void;
}

interface Linha {
    numero: number;
    nome: string;
    local: string;
    date: string;
    erro?: string;
}

const EXEMPLO = `27/02 | KNO
20/03 | Limeira
24/04 | KNO
22/05 | Arujá
19/06 | Arujá
22/07 | Paulínia
26/08 | Paulínia
25/09 | KNO
23/10 | KNO
20/11 | KNO
11/12 | KNO | Grande Final`;

function tracadoDoLocal(local: string): string {
    const l = local.toLowerCase();
    if (l.includes('kno') || l.includes('nova odessa')) return 'KNO_A';
    if (l.includes('paul')) return 'Paulínia';
    return 'DEFAULT';
}

/** Le `DD/MM | Local` ou `DD/MM | Local | Nome da etapa`. O ano vem de fora. */
function interpretar(texto: string, ano: number, aConfirmar: boolean): Linha[] {
    const linhas = texto.split('\n').map(l => l.trim()).filter(Boolean);

    return linhas.map((linha, i) => {
        const numero = i + 1;
        const partes = linha.split('|').map(p => p.trim());
        const base: Linha = { numero, nome: `Etapa ${numero}`, local: '', date: '' };

        if (partes.length < 2 || !partes[0] || !partes[1]) {
            return { ...base, erro: `Linha ${numero}: use "DD/MM | Local".` };
        }

        const [diaStr, mesStr] = partes[0].split('/');
        const dia = Number(diaStr);
        const mes = Number(mesStr);
        if (!dia || !mes || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
            return { ...base, erro: `Linha ${numero}: data "${partes[0]}" nao confere.` };
        }

        const d = new Date(ano, mes - 1, dia, 12, 0, 0);
        if (d.getMonth() !== mes - 1 || d.getDate() !== dia) {
            return { ...base, erro: `Linha ${numero}: ${partes[0]} nao existe em ${ano}.` };
        }

        const local = aConfirmar && !/\(a confirmar\)/i.test(partes[1])
            ? `${partes[1]} (A confirmar)`
            : partes[1];

        return {
            numero,
            nome: partes[2] || `Etapa ${numero}`,
            local,
            date: `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`,
        };
    });
}

export function NovaTemporada({ anoSugerido, etapasExistentesPorAno, onClose, onCriada }: Props) {
    const [ano, setAno] = useState(anoSugerido);
    const [texto, setTexto] = useState(EXEMPLO);
    const [aConfirmar, setAConfirmar] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [erroSalvar, setErroSalvar] = useState<string | null>(null);

    const linhas = useMemo(() => interpretar(texto, ano, aConfirmar), [texto, ano, aConfirmar]);
    const erros = linhas.filter(l => l.erro);
    const validas = linhas.filter(l => !l.erro);
    const jaExistem = etapasExistentesPorAno[ano] || 0;

    const criar = async () => {
        if (validas.length === 0) return;
        setSalvando(true);
        setErroSalvar(null);

        const payload = validas.map(l => {
            const { time, period } = padraoDoDia(l.date);
            return {
                stage_number: l.numero,
                name: l.nome,
                location: l.local,
                date: l.date,
                is_active: false,
                period,
                time,
                training_date: dataDoTreino(l.date),
                day_of_week: diaDaSemana(l.date),
                track_id: tracadoDoLocal(l.local),
            };
        });

        const { data, error } = await supabase.from('stages').insert(payload).select();
        setSalvando(false);

        if (error || !data) {
            setErroSalvar(error?.message || 'Nao foi possivel criar a temporada.');
            return;
        }
        onCriada(data as Stage[]);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-8">
                {/* Cabecalho */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-[#2E6A9C] text-white rounded-xl">
                            <CalendarPlus size={20} />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-slate-800 leading-none" style={{ fontFamily: 'Teko, sans-serif', letterSpacing: '0.05em' }}>
                                NOVA TEMPORADA
                            </h3>
                            <p className="text-xs text-gray-400 mt-1">Cria todas as etapas de uma vez</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-gray-400 hover:bg-gray-50 rounded-lg">
                        <X size={20} />
                    </button>
                </div>

                <div className="p-6 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase">Ano da temporada</label>
                            <input
                                type="number"
                                value={ano}
                                onChange={e => setAno(parseInt(e.target.value) || anoSugerido)}
                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                            />
                        </div>
                        <div className="md:col-span-2 flex items-end">
                            <label className="flex items-center gap-2 text-sm text-slate-600 pb-2">
                                <input
                                    type="checkbox"
                                    checked={aConfirmar}
                                    onChange={e => setAConfirmar(e.target.checked)}
                                    className="rounded border-gray-300 text-[#2E6A9C]"
                                />
                                Acrescentar <strong>(A confirmar)</strong> ao lado de cada local
                            </label>
                        </div>
                    </div>

                    <div>
                        <label className="text-[10px] font-bold text-gray-400 uppercase">
                            Uma etapa por linha — <span className="normal-case font-normal">DD/MM | Local | Nome (o nome é opcional)</span>
                        </label>
                        <textarea
                            value={texto}
                            onChange={e => setTexto(e.target.value)}
                            rows={12}
                            spellCheck={false}
                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono resize-y"
                        />
                        <p className="text-xs text-gray-400 mt-1.5">
                            O treino é calculado sozinho: uma semana antes da corrida, ou no sábado
                            anterior quando a corrida cai no meio da semana. Horário e período seguem
                            o dia da semana (sábado 08:00 diurna, meio de semana 19:00 noturna) e
                            podem ser ajustados depois etapa por etapa.
                        </p>
                    </div>

                    {jaExistem > 0 && (
                        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
                            <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
                            <p className="text-sm text-amber-800">
                                {ano} já tem <strong>{jaExistem}</strong> etapa(s) cadastrada(s). Criar
                                agora vai somar às que existem, não substituí-las.
                            </p>
                        </div>
                    )}

                    {erros.length > 0 && (
                        <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-1">
                            {erros.map(e => (
                                <p key={e.numero} className="text-sm text-red-700">{e.erro}</p>
                            ))}
                        </div>
                    )}

                    {/* Previa */}
                    {validas.length > 0 && (
                        <div className="border border-gray-100 rounded-xl overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-slate-50 text-[10px] uppercase tracking-widest text-gray-400">
                                    <tr>
                                        <th className="text-left py-2.5 px-4">Etapa</th>
                                        <th className="text-left py-2.5 px-4">Corrida</th>
                                        <th className="text-left py-2.5 px-4">Treino</th>
                                        <th className="text-left py-2.5 px-4">Local</th>
                                        <th className="text-left py-2.5 px-4">Horário</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {validas.map(l => {
                                        const { time } = padraoDoDia(l.date);
                                        const [, m, d] = l.date.split('-');
                                        return (
                                            <tr key={l.numero}>
                                                <td className="py-2.5 px-4 font-bold text-slate-700">{l.nome}</td>
                                                <td className="py-2.5 px-4 text-slate-600">
                                                    {d}/{m} <span className="text-gray-400">· {diaDaSemana(l.date)}</span>
                                                </td>
                                                <td className="py-2.5 px-4 text-[#2E6A9C] font-medium">{dataDoTreino(l.date)}</td>
                                                <td className="py-2.5 px-4 text-slate-600">{l.local}</td>
                                                <td className="py-2.5 px-4 text-gray-400">{time}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {erroSalvar && (
                        <p className="text-sm text-red-600">{erroSalvar}</p>
                    )}
                </div>

                {/* Rodape */}
                <div className="flex gap-3 px-6 py-5 border-t border-gray-100">
                    <button
                        onClick={criar}
                        disabled={salvando || validas.length === 0 || erros.length > 0}
                        className="flex-1 flex items-center justify-center gap-2 bg-[#2E6A9C] text-white py-3 rounded-xl font-bold hover:bg-[#1e4669] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                        style={{ fontFamily: 'Teko, sans-serif', letterSpacing: '0.1em' }}
                    >
                        <Check size={20} />
                        {salvando ? 'CRIANDO...' : `CRIAR ${validas.length} ETAPA(S) DE ${ano}`}
                    </button>
                    <button onClick={onClose} className="px-6 border border-gray-200 text-gray-400 rounded-xl hover:bg-gray-50">
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
}

export default NovaTemporada;
