import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit, Trash2, MapPin, Calendar as CalendarIcon, Check, X, Flag, CornerUpRight, Activity, FileText, Hash, Info, CalendarPlus } from 'lucide-react';
import { supabase, type Stage } from '../../lib/supabase';
import { ImageUpload } from '../components/ImageUpload';
import { NovaTemporada } from '../components/NovaTemporada';
import {
    anoDaTemporada,
    dataDoTreino,
    diaDaSemana,
    paraISO,
    temporadaCorrente,
    temporadasDisponiveis,
} from '../../lib/temporadas';



export function Stages() {
    const [stages, setStages] = useState<Stage[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<Stage | null>(null);
    const [temporada, setTemporada] = useState<number | null>(null);
    const [mostrarNovaTemporada, setMostrarNovaTemporada] = useState(false);

    useEffect(() => {
        fetchStages();
    }, []);

    const fetchStages = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('stages')
            .select('*')
            .order('stage_number', { ascending: true });

        if (!error && data) {
            setStages(data);
            // Abre direto na temporada que esta correndo (ou na mais recente).
            setTemporada(atual => atual ?? temporadaCorrente(data));
        }
        setLoading(false);
    };

    const handleEdit = (stage: Stage) => {
        setEditingId(stage.id);
        setEditForm({ ...stage });
    };

    // Temporada = ano da data da corrida. Ver lib/temporadas.ts para o porque.
    const anos = useMemo(() => temporadasDisponiveis(stages), [stages]);
    const temporadaAtiva = temporada ?? anos[0] ?? new Date().getFullYear();
    const etapasDaTemporada = useMemo(
        () => stages.filter(s => anoDaTemporada(s.date) === temporadaAtiva),
        [stages, temporadaAtiva],
    );
    const etapasPorAno = useMemo(() => {
        const mapa: Record<number, number> = {};
        for (const s of stages) {
            const ano = anoDaTemporada(s.date);
            if (ano) mapa[ano] = (mapa[ano] || 0) + 1;
        }
        return mapa;
    }, [stages]);

    /**
     * Mudar a data da corrida recalcula o treino e o dia da semana. Os dois
     * campos continuam editaveis a mao depois, para o caso de excecao.
     */
    const aplicarDataDaCorrida = (novaData: string) => {
        setEditForm(form => form && ({
            ...form,
            date: novaData,
            training_date: dataDoTreino(novaData),
            day_of_week: diaDaSemana(novaData),
        }));
    };

    /** Sugere 4 semanas depois da ultima etapa ja cadastrada na temporada. */
    const sugerirProximaData = (): string => {
        const ultima = [...etapasDaTemporada].sort((a, b) => a.date.localeCompare(b.date)).pop();
        if (!ultima) return `${temporadaAtiva}-02-01`;
        const [ano, mes, dia] = ultima.date.split('-').map(Number);
        const proxima = new Date(ano, mes - 1, dia, 12, 0, 0);
        proxima.setDate(proxima.getDate() + 28);
        return paraISO(proxima);
    };

    const abrirNovaEtapa = () => {
        const date = sugerirProximaData();
        const numero = etapasDaTemporada.reduce((max, s) => Math.max(max, s.stage_number || 0), 0) + 1;
        setEditingId('new');
        setEditForm({
            id: '',
            stage_number: numero,
            name: `Etapa ${numero}`,
            location: '',
            date,
            training_date: dataDoTreino(date),
            day_of_week: diaDaSemana(date),
            is_active: false,
            created_at: new Date().toISOString(),
            track_image_url: null,
        });
    };

    const handleSave = async () => {
        if (!editForm) return;

        const stageData = {
            name: editForm.name,
            location: editForm.location,
            date: editForm.date,
            is_active: editForm.is_active,
            track_length: editForm.track_length,
            track_corners: editForm.track_corners,
            track_record: editForm.track_record,
            track_description: editForm.track_description,
            track_id: editForm.track_id,
            period: editForm.period,
            training_date: editForm.training_date,
            time: editForm.time,
            tire: editForm.tire,
            day_of_week: editForm.day_of_week,
            stage_number: editForm.stage_number,
            track_image_url: editForm.track_image_url
        };

        if (editingId === 'new') {
            const { data, error } = await supabase
                .from('stages')
                .insert([stageData])
                .select();

            if (!error && data) {
                setStages([...stages, data[0]].sort((a, b) => a.stage_number - b.stage_number));
                setTemporada(anoDaTemporada(data[0].date));
                setEditingId(null);
                setEditForm(null);
            } else {
                alert('Erro ao criar: ' + error?.message);
            }
        } else {
            const { error } = await supabase
                .from('stages')
                .update(stageData)
                .eq('id', editForm.id);

            if (!error) {
                setStages(stages.map(s => s.id === editForm.id ? editForm : s).sort((a, b) => a.stage_number - b.stage_number));
                setEditingId(null);
                setEditForm(null);
            } else {
                alert('Erro ao salvar: ' + error.message);
            }
        }
    };

    const handleCancel = () => {
        setEditingId(null);
        setEditForm(null);
    };

    const handleDelete = async (id: string) => {
        if (confirm('Tem certeza que deseja excluir esta etapa?')) {
            const { error } = await supabase
                .from('stages')
                .delete()
                .eq('id', id);

            if (!error) {
                setStages(stages.filter(s => s.id !== id));
            } else {
                alert('Erro ao excluir: ' + error.message);
            }
        }
    };

    const formatDate = (dateStr: string) => {
        if (!dateStr) return '-';
        // Parse YYYY-MM-DD manually to avoid timezone shifts
        const [year, month, day] = dateStr.split('-').map(Number);
        const date = new Date(year, month - 1, day);
        return date.toLocaleDateString('pt-BR');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#2E6A9C]"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-20">
            {/* Header */}
            <div className="flex items-center justify-between">
                <p className="text-gray-500">Gerencie as temporadas, as etapas e os dados técnicos das pistas</p>
                <button
                    onClick={abrirNovaEtapa}
                    className="flex items-center gap-2 px-4 py-2 bg-[#2E6A9C] text-white rounded-lg hover:bg-[#1e4669] transition-colors"
                >
                    <Plus size={20} />
                    <span style={{ fontFamily: 'Teko, sans-serif' }}>Nova Etapa</span>
                </button>
            </div>

            {/* Seletor de temporada */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap items-center gap-3">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mr-1">Temporada</span>
                {anos.map(ano => (
                    <button
                        key={ano}
                        onClick={() => { setEditingId(null); setEditForm(null); setTemporada(ano); }}
                        className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${ano === temporadaAtiva
                            ? 'bg-[#2E6A9C] text-white shadow-sm'
                            : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}
                    >
                        {ano}
                        <span className="ml-2 opacity-60 font-normal">{etapasPorAno[ano]}</span>
                    </button>
                ))}
                <button
                    onClick={() => setMostrarNovaTemporada(true)}
                    className="ml-auto flex items-center gap-2 px-4 py-2 border border-[#2E6A9C]/30 text-[#2E6A9C] rounded-lg text-sm font-bold hover:bg-blue-50 transition-colors"
                >
                    <CalendarPlus size={18} />
                    Nova Temporada
                </button>
            </div>

            {etapasDaTemporada.length === 0 && editingId !== 'new' && (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-10 text-center">
                    <p className="text-gray-400 text-sm">
                        A temporada {temporadaAtiva} ainda não tem etapas. Use <strong>Nova Temporada</strong> para
                        criar o calendário inteiro de uma vez, ou <strong>Nova Etapa</strong> para adicionar uma por vez.
                    </p>
                </div>
            )}

            {/* Stages Grid (Mobile) / Table (Desktop) */}
            <div className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100">
                {/* Desktop View (lg and above) */}
                <div className="hidden lg:block overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-50 border-b border-gray-200">
                            <tr>
                                <th className="text-left py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-widest">Etapa Info</th>
                                <th className="text-left py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-widest">Local & Dia</th>
                                <th className="text-left py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-widest">Horário & Pneu</th>
                                <th className="text-left py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-widest">Metadata Técnico</th>
                                <th className="text-right py-4 px-6 text-xs font-bold text-gray-400 uppercase tracking-widest">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {/* New Stage Form Row */}
                            {editingId === 'new' && editForm && (
                                <tr>
                                    <td colSpan={5} className="p-8 bg-blue-50/30">
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                            {/* Column 1 */}
                                            <div className="space-y-4">
                                                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                    <CalendarIcon size={16} className="text-[#2E6A9C]" />
                                                    Nova Etapa
                                                </h4>
                                                <div className="space-y-3">
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase">Nome da Etapa</label>
                                                        <input type="text" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="ex: Etapa 3" />
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Nº da Etapa</label>
                                                            <input type="number" value={editForm.stage_number} onChange={e => setEditForm({ ...editForm, stage_number: parseInt(e.target.value) })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Período</label>
                                                            <select value={editForm.period || 'Diurna'} onChange={e => setEditForm({ ...editForm, period: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                                                                <option value="Diurna">Diurna</option>
                                                                <option value="Noturna">Noturna</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase">Localização</label>
                                                        <input type="text" value={editForm.location} onChange={e => setEditForm({ ...editForm, location: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="ex: KNO" />
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Data da Corrida</label>
                                                            <input type="date" value={editForm.date} onChange={e => aplicarDataDaCorrida(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Data do Treino</label>
                                                            <input type="text" placeholder="ex: 21/03/26" value={editForm.training_date || ''} onChange={e => setEditForm({ ...editForm, training_date: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Dia da Semana</label>
                                                            <input type="text" placeholder="ex: Sábado" value={editForm.day_of_week || ''} onChange={e => setEditForm({ ...editForm, day_of_week: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Horário</label>
                                                            <input type="text" placeholder="ex: 08:00 às 12:00" value={editForm.time || ''} onChange={e => setEditForm({ ...editForm, time: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase">Pneu</label>
                                                        <input type="text" placeholder="ex: PNEU 01" value={editForm.tire || ''} onChange={e => setEditForm({ ...editForm, tire: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                    </div>
                                                    <div className="flex items-center gap-2 pt-2">
                                                        <input type="checkbox" id="active-new" checked={editForm.is_active} onChange={e => setEditForm({ ...editForm, is_active: e.target.checked })} className="rounded border-gray-300 text-[#2E6A9C]" />
                                                        <label htmlFor="active-new" className="text-sm font-medium text-gray-700">Etapa Ativa (Próxima)</label>
                                                    </div>
                                                </div>
                                            </div>
                                            {/* Column 2 */}
                                            <div className="space-y-4">
                                                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                    <Activity size={16} className="text-[#F5B500]" />
                                                    Dados Técnicos
                                                </h4>
                                                <div className="space-y-3">
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Extensão</label>
                                                            <input type="text" placeholder="ex: 1.250m" value={editForm.track_length || ''} onChange={e => setEditForm({ ...editForm, track_length: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Curvas</label>
                                                            <input type="number" placeholder="14" value={editForm.track_corners || 0} onChange={e => setEditForm({ ...editForm, track_corners: parseInt(e.target.value) })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase">Recorde da Pista</label>
                                                        <input type="text" placeholder="ex: 48.920s" value={editForm.track_record || ''} onChange={e => setEditForm({ ...editForm, track_record: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono text-[#F5B500]" />
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-400 uppercase">ID do Traçado (SVG)</label>
                                                        <select value={editForm.track_id || 'KNO_A'} onChange={e => setEditForm({ ...editForm, track_id: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                                                            <option value="KNO_A">KNO Traçado Norte</option>
                                                            <option value="KNO_B">KNO Traçado Sul</option>
                                                            <option value="Paulínia">San Marino Paulínia</option>
                                                            <option value="DEFAULT">Circuito Padrão</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            </div>
                                            {/* Column 3 */}
                                            <div className="space-y-4">
                                                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                    <FileText size={16} className="text-gray-400" />
                                                    Descrição
                                                </h4>
                                                <textarea value={editForm.track_description || ''} onChange={e => setEditForm({ ...editForm, track_description: e.target.value })} rows={5} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none" placeholder="Breve descrição técnica do circuito..." />
                                                <div className="flex gap-3 pt-2">
                                                    <button onClick={handleSave} className="flex-1 flex items-center justify-center gap-2 bg-[#2E6A9C] text-white py-3 rounded-xl font-bold hover:bg-[#1e4669] transition-all" style={{ fontFamily: 'Teko, sans-serif', letterSpacing: '0.1em' }}>
                                                        <Check size={20} /> CRIAR ETAPA
                                                    </button>
                                                    <button onClick={handleCancel} className="px-6 border border-gray-200 text-gray-400 flex items-center justify-center rounded-xl hover:bg-gray-50 transition-all">
                                                        <X size={20} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                            {etapasDaTemporada.map((stage) => (
                                <tr key={stage.id} className={`hover:bg-gray-50/50 transition-colors ${editingId === stage.id ? 'bg-blue-50/30' : ''}`}>
                                    {editingId === stage.id && editForm ? (
                                        <td colSpan={5} className="p-8">
                                            {/* (Existing Edit Form Content remains same) */}
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                                                {/* Column 1: Basic Info */}
                                                <div className="space-y-4">
                                                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                        <CalendarIcon size={16} className="text-[#2E6A9C]" />
                                                        Informações Básicas
                                                    </h4>
                                                    <div className="space-y-3">
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Nome da Etapa</label>
                                                            <input
                                                                type="text"
                                                                value={editForm.name}
                                                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#2E6A9C] outline-none"
                                                                placeholder="ex: Etapa 1"
                                                            />
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Número da Etapa</label>
                                                                <input
                                                                    type="number"
                                                                    value={editForm.stage_number}
                                                                    onChange={(e) => setEditForm({ ...editForm, stage_number: parseInt(e.target.value) })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Período</label>
                                                                <select
                                                                    value={editForm.period || 'Diurna'}
                                                                    onChange={(e) => setEditForm({ ...editForm, period: e.target.value })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                >
                                                                    <option value="Diurna">Diurna</option>
                                                                    <option value="Noturna">Noturna</option>
                                                                </select>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Localização</label>
                                                            <input
                                                                type="text"
                                                                value={editForm.location}
                                                                onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                                                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                            />
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Data da Corrida</label>
                                                                <input
                                                                    type="date"
                                                                    value={editForm.date}
                                                                    onChange={(e) => aplicarDataDaCorrida(e.target.value)}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Data do Treino</label>
                                                                <input
                                                                    type="text"
                                                                    placeholder="ex: 21/03/26"
                                                                    value={editForm.training_date || ''}
                                                                    onChange={(e) => setEditForm({ ...editForm, training_date: e.target.value })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Dia da Semana</label>
                                                                <input
                                                                    type="text"
                                                                    placeholder="ex: Sábado"
                                                                    value={editForm.day_of_week || ''}
                                                                    onChange={(e) => setEditForm({ ...editForm, day_of_week: e.target.value })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase">Horário</label>
                                                                <input
                                                                    type="text"
                                                                    placeholder="ex: 08:00 às 12:00"
                                                                    value={editForm.time || ''}
                                                                    onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase">Pneu</label>
                                                            <input
                                                                type="text"
                                                                placeholder="ex: PNEU 01"
                                                                value={editForm.tire || ''}
                                                                onChange={(e) => setEditForm({ ...editForm, tire: e.target.value })}
                                                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                            />
                                                        </div>
                                                        <div className="flex items-center gap-2 pt-2">
                                                            <input
                                                                type="checkbox"
                                                                id={`active-${stage.id}`}
                                                                checked={editForm.is_active}
                                                                onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                                                                className="rounded border-gray-300 text-[#2E6A9C] focus:ring-[#2E6A9C]"
                                                            />
                                                            <label htmlFor={`active-${stage.id}`} className="text-sm font-medium text-gray-700">Etapa Ativa (Próxima)</label>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Column 2: Technical Data */}
                                                <div className="space-y-4">
                                                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                        <Activity size={16} className="text-[#F5B500]" />
                                                        Dados Técnicos (HUD 3D)
                                                    </h4>
                                                    <div className="space-y-3">
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                                                                    <Flag size={10} /> Extensão
                                                                </label>
                                                                <input
                                                                    type="text"
                                                                    placeholder="ex: 1.250m"
                                                                    value={editForm.track_length || ''}
                                                                    onChange={(e) => setEditForm({ ...editForm, track_length: e.target.value })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                                                                    <CornerUpRight size={10} /> Curvas
                                                                </label>
                                                                <input
                                                                    type="number"
                                                                    placeholder="14"
                                                                    value={editForm.track_corners || 0}
                                                                    onChange={(e) => setEditForm({ ...editForm, track_corners: parseInt(e.target.value) })}
                                                                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                                                                <Activity size={10} /> Recorde da Pista
                                                            </label>
                                                            <input
                                                                type="text"
                                                                placeholder="ex: 48.920s"
                                                                value={editForm.track_record || ''}
                                                                onChange={(e) => setEditForm({ ...editForm, track_record: e.target.value })}
                                                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono text-[#F5B500]"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-bold text-gray-400 uppercase flex items-center gap-1">
                                                                <Hash size={10} /> ID do Traçado (SVG)
                                                            </label>
                                                            <select
                                                                value={editForm.track_id || 'KNO_A'}
                                                                onChange={(e) => setEditForm({ ...editForm, track_id: e.target.value })}
                                                                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                                                            >
                                                                <option value="KNO_A">KNO Traçado Norte</option>
                                                                <option value="KNO_B">KNO Traçado Sul</option>
                                                                <option value="Paulínia">San Marino Paulínia</option>
                                                                <option value="DEFAULT">Circuito Padrão</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Column 3: Description, Image & Actions */}
                                                <div className="space-y-4">
                                                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                                                        <Activity size={16} className="text-[#2E6A9C]" />
                                                        Traçado da Pista (Imagem)
                                                    </h4>
                                                    <div className="flex justify-center mb-4">
                                                        <ImageUpload
                                                            value={editForm.track_image_url || undefined}
                                                            shape="square"
                                                            size="lg"
                                                            onChange={(_, preview) => setEditForm({ ...editForm, track_image_url: preview })}
                                                            placeholder="Faça o upload do traçado"
                                                        />
                                                    </div>

                                                    <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2 mt-6">
                                                        <FileText size={16} className="text-gray-400" />
                                                        Descrição
                                                    </h4>
                                                    <div>
                                                        <textarea
                                                            value={editForm.track_description || ''}
                                                            onChange={(e) => setEditForm({ ...editForm, track_description: e.target.value })}
                                                            rows={2}
                                                            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none"
                                                            placeholder="Breve descrição técnica do circuito..."
                                                        />
                                                    </div>
                                                    <div className="flex gap-3 pt-4">
                                                        <button
                                                            onClick={handleSave}
                                                            className="flex-1 flex items-center justify-center gap-2 bg-[#2E6A9C] text-white py-3 rounded-xl font-bold hover:bg-[#1e4669] transition-all"
                                                            style={{ fontFamily: 'Teko, sans-serif', letterSpacing: '0.1em' }}
                                                        >
                                                            <Check size={20} /> SALVAR
                                                        </button>
                                                        <button
                                                            onClick={handleCancel}
                                                            className="px-6 border border-gray-200 text-gray-400 flex items-center justify-center rounded-xl hover:bg-gray-50 transition-all"
                                                        >
                                                            <X size={20} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                    ) : (
                                        <>
                                            <td className="py-6 px-6">
                                                <div className="flex flex-col">
                                                    <span className="font-bold text-slate-800 text-xl leading-none mb-1" style={{ fontFamily: 'Teko, sans-serif' }}>
                                                        {stage.name}
                                                    </span>
                                                    <div className="flex items-center gap-2 text-gray-400 text-xs">
                                                        <CalendarIcon size={12} />
                                                        {formatDate(stage.date)}
                                                        {stage.is_active && (
                                                            <span className="ml-2 px-2 py-0.5 bg-[#F5B500]/10 text-[#F5B500] rounded text-[10px] font-black uppercase">Ativa</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-6 px-6">
                                                <div className="flex items-center gap-3">
                                                    <div className="p-2 bg-blue-50 rounded-lg text-[#2E6A9C]">
                                                        <MapPin size={18} />
                                                    </div>
                                                    <div>
                                                        <div className="text-sm font-bold text-slate-700">{stage.location}</div>
                                                        <div className="text-[10px] text-gray-400 uppercase tracking-widest">{stage.day_of_week || 'Sábado'}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-6 px-6">
                                                <div className="flex flex-col">
                                                    <span className="text-xs font-bold text-slate-600">{stage.time || '08:00 às 12:00'}</span>
                                                    <span className="text-[10px] text-[#F5B500] font-black uppercase tracking-widest">{stage.tire || 'PNEU 01'}</span>
                                                </div>
                                            </td>
                                            <td className="py-6 px-6">
                                                <div className="flex items-center gap-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">Recorde</span>
                                                        <span className="text-sm font-mono font-bold text-[#F5B500]">{stage.track_record || '-'}</span>
                                                    </div>
                                                    <div className="w-px h-8 bg-gray-100" />
                                                    <div className="flex flex-col">
                                                        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">Extensão</span>
                                                        <span className="text-sm font-bold text-slate-600">{stage.track_length || '-'}</span>
                                                    </div>
                                                    <div className="w-px h-8 bg-gray-100" />
                                                    <div className="flex flex-col">
                                                        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-tighter">Curvas</span>
                                                        <span className="text-sm font-bold text-slate-600">{stage.track_corners || '-'}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-6 px-6 text-right">
                                                <div className="flex justify-end gap-2">
                                                    <button
                                                        onClick={() => handleEdit(stage)}
                                                        className="p-3 text-[#2E6A9C] hover:bg-blue-50 bg-slate-50 rounded-xl transition-all"
                                                        title="Editar"
                                                    >
                                                        <Edit size={20} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(stage.id)}
                                                        className="p-3 text-red-500 hover:bg-red-50 bg-slate-50 rounded-xl transition-all"
                                                    >
                                                        <Trash2 size={20} />
                                                    </button>
                                                </div>
                                            </td>
                                        </>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Mobile View (sm/md) */}
                <div className="lg:hidden divide-y divide-gray-100">
                    {/* New Stage Form (Mobile) */}
                    {editingId === 'new' && editForm && (
                        <div className="p-4 space-y-4 border-b border-[#2E6A9C]/20 bg-blue-50/20">
                            <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: 'Teko, sans-serif' }}>Nova Etapa</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-bold text-gray-400 uppercase">Nome</label>
                                    <input type="text" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase">Número</label>
                                        <input type="number" value={editForm.stage_number} onChange={e => setEditForm({ ...editForm, stage_number: parseInt(e.target.value) })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase">Período</label>
                                        <select value={editForm.period || 'Diurna'} onChange={e => setEditForm({ ...editForm, period: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                                            <option value="Diurna">Diurna</option>
                                            <option value="Noturna">Noturna</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-400 uppercase">Local</label>
                                    <input type="text" value={editForm.location} onChange={e => setEditForm({ ...editForm, location: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase">Data Corrida</label>
                                        <input type="date" value={editForm.date} onChange={e => aplicarDataDaCorrida(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                    </div>
                                    <div>
                                        <label className="text-xs font-bold text-gray-400 uppercase">Horário</label>
                                        <input type="text" placeholder="08:00 às 12:00" value={editForm.time || ''} onChange={e => setEditForm({ ...editForm, time: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">Traçado da Pista (Imagem)</label>
                                    <div className="flex justify-center">
                                        <ImageUpload
                                            value={editForm.track_image_url || undefined}
                                            shape="square"
                                            size="md"
                                            onChange={(_, preview) => setEditForm({ ...editForm, track_image_url: preview })}
                                            placeholder="Upload do Traçado"
                                        />
                                    </div>
                                </div>
                                <div className="flex gap-2 pt-2">
                                    <button onClick={handleSave} className="flex-1 bg-[#2E6A9C] text-white py-2 rounded-lg font-bold text-xs uppercase tracking-widest">Criar Etapa</button>
                                    <button onClick={handleCancel} className="px-4 border border-gray-200 rounded-lg"><X size={18} /></button>
                                </div>
                            </div>
                        </div>
                    )}
                    {etapasDaTemporada.map((stage) => (
                        <div key={stage.id} className="p-4 space-y-4">
                            {editingId === stage.id && editForm ? (
                                <div className="space-y-6">
                                    <h3 className="text-lg font-bold text-slate-800" style={{ fontFamily: 'Teko, sans-serif' }}>Editando {stage.name}</h3>
                                    {/* Simplified Edit Form for Mobile */}
                                    <div className="space-y-4">
                                        <div>
                                            <label className="text-xs font-bold text-gray-400 uppercase">Nome</label>
                                            <input type="text" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Número</label>
                                                <input type="number" value={editForm.stage_number} onChange={e => setEditForm({ ...editForm, stage_number: parseInt(e.target.value) })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Período</label>
                                                <select value={editForm.period || 'Diurna'} onChange={e => setEditForm({ ...editForm, period: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                                                    <option value="Diurna">Diurna</option>
                                                    <option value="Noturna">Noturna</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-400 uppercase">Local</label>
                                            <input type="text" value={editForm.location} onChange={e => setEditForm({ ...editForm, location: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Data Corrida</label>
                                                <input type="date" value={editForm.date} onChange={e => aplicarDataDaCorrida(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Data Treino</label>
                                                <input type="text" value={editForm.training_date || ''} onChange={e => setEditForm({ ...editForm, training_date: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Extensão</label>
                                                <input type="text" value={editForm.track_length || ''} onChange={e => setEditForm({ ...editForm, track_length: e.target.value })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                            </div>
                                            <div>
                                                <label className="text-xs font-bold text-gray-400 uppercase">Curvas</label>
                                                <input type="number" value={editForm.track_corners || 0} onChange={e => setEditForm({ ...editForm, track_corners: parseInt(e.target.value) })} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-xs font-bold text-gray-400 uppercase mb-2 block">Traçado da Pista (Imagem)</label>
                                            <div className="flex justify-center">
                                                <ImageUpload
                                                    value={editForm.track_image_url || undefined}
                                                    shape="square"
                                                    size="md"
                                                    onChange={(_, preview) => setEditForm({ ...editForm, track_image_url: preview })}
                                                    placeholder="Upload do Traçado"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex gap-2 pt-2">
                                            <button onClick={handleSave} className="flex-1 bg-[#2E6A9C] text-white py-2 rounded-lg font-bold text-xs uppercase tracking-widest">Salvar</button>
                                            <button onClick={handleCancel} className="px-4 border border-gray-200 rounded-lg"> <X size={18} /> </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex justify-between items-start">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-slate-800 text-lg" style={{ fontFamily: 'Teko, sans-serif' }}>{stage.name}</h3>
                                            {stage.is_active && <span className="px-1.5 py-0.5 bg-yellow-400 text-black text-[8px] font-black rounded uppercase">Ativa</span>}
                                        </div>
                                        <div className="text-xs text-gray-500 font-medium flex items-center gap-1">
                                            <CalendarIcon size={12} /> {formatDate(stage.date)}
                                        </div>
                                        <div className="text-xs text-[#2E6A9C] font-bold flex items-center gap-1">
                                            <MapPin size={12} /> {stage.location}
                                        </div>
                                        <div className="flex items-center gap-3 pt-2 text-[10px] text-gray-400 font-bold uppercase">
                                            <span>{stage.training_date || '-'} (Treino)</span>
                                            <span>•</span>
                                            <span>{stage.time || '-'}</span>
                                            <span>•</span>
                                            <span className="text-[#F5B500]">{stage.tire || '-'}</span>
                                        </div>
                                        <div className="flex items-center gap-3 pt-1 text-[10px] text-gray-300 font-medium uppercase">
                                            <span>{stage.track_length || '-'}</span>
                                            <span>•</span>
                                            <span>{stage.track_corners || '-'} Curvas</span>
                                            <span>•</span>
                                            <span>{stage.track_record || '-'}</span>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => handleEdit(stage)} className="p-2 bg-blue-50 text-[#2E6A9C] rounded-lg"><Edit size={16} /></button>
                                        <button onClick={() => handleDelete(stage.id)} className="p-2 bg-red-50 text-red-500 rounded-lg"><Trash2 size={16} /></button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {mostrarNovaTemporada && (
                <NovaTemporada
                    anoSugerido={temporadaAtiva + 1}
                    etapasExistentesPorAno={etapasPorAno}
                    onClose={() => setMostrarNovaTemporada(false)}
                    onCriada={(novas) => {
                        setStages(atuais => [...atuais, ...novas]);
                        setTemporada(anoDaTemporada(novas[0]?.date) ?? temporadaAtiva);
                    }}
                />
            )}

            {/* Hint Box */}
            <div className="bg-[#2E6A9C]/5 border border-[#2E6A9C]/10 rounded-2xl p-6 flex items-start gap-4">
                <div className="p-3 bg-[#2E6A9C] text-white rounded-xl">
                    <Info size={24} />
                </div>
                <div>
                    <h5 className="font-bold text-[#2E6A9C] uppercase tracking-wider mb-1" style={{ fontFamily: 'Teko, sans-serif', fontSize: '1.25rem' }}>Dica do Sistema</h5>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        Cada temporada é o ano da data da corrida: mudar a data de uma etapa para outro
                        ano já a move de temporada. A <strong>Data do Treino</strong> e o <strong>Dia da Semana</strong> são
                        recalculados sozinhos quando você muda a data da corrida (uma semana antes, ou
                        sábado anterior se a corrida cair no meio da semana) e podem ser ajustados à mão.
                        As informações técnicas (Recorde, Extensão, Curvas e Descrição) aparecem no <strong>Scanner 3D</strong> do
                        Calendário; associe o <strong>ID do Traçado</strong> correto para o desenho da pista bater com os dados.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Stages;
