// Cria a temporada 2027 e devolve a Etapa 1 de 2026 ao calendario.
// Uso: node cria-temporada-2027.cjs [--aplicar]
// Sem --aplicar so mostra o que faria. Pode rodar de novo: so insere o que
// ainda nao existe (compara pela data da corrida).
const fs = require('fs');
const path = require('path');

const env = fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8');
const URL = env.match(/VITE_SUPABASE_URL=(.*)/)[1].trim();
const KEY = env.match(/VITE_SUPABASE_ANON_KEY=(.*)/)[1].trim();
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const dois = n => String(n).padStart(2, '0');
const br = d => dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear();
const comoData = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d, 12, 0, 0); };

function treino(iso) {
    const corrida = comoData(iso);
    const t = new Date(corrida);
    if (corrida.getDay() === 6) t.setDate(t.getDate() - 7);
    else do { t.setDate(t.getDate() - 1); } while (t.getDay() !== 6);
    return br(t);
}
const diaSemana = iso => DIAS[comoData(iso).getDay()];
const fds = iso => [0, 6].includes(comoData(iso).getDay());

const KNO = { track_id: 'KNO_A', track_length: '1.500m', track_corners: 15, track_record: '48.920s', track_description: 'O traçado principal de Nova Odessa, com a maior reta do estado e curvas de alta velocidade.' };
const PAU = { track_id: 'Paulínia', track_length: '1.150m', track_corners: 12, track_record: '46.750s', track_description: 'Kartódromo San Marino, famoso pelo seu asfalto impecável e iluminação de estádio para corridas noturnas.' };
// PostgREST exige o mesmo conjunto de chaves em todos os objetos de um insert
// em lote, por isso as pistas sem dados tecnicos levam os campos como null.
const OUTRA = { track_id: 'DEFAULT', track_length: null, track_corners: null, track_record: null, track_description: null };

// A Etapa 1 de 2027 ja existe no banco, por isso a lista comeca na 2.
const CALENDARIO_2027 = [
    { n: 2, nome: 'Etapa 2', date: '2027-03-20', local: 'Limeira', pista: OUTRA },
    { n: 3, nome: 'Etapa 3', date: '2027-04-24', local: 'KNO', pista: KNO },
    { n: 4, nome: 'Etapa 4', date: '2027-05-22', local: 'Arujá', pista: OUTRA },
    { n: 5, nome: 'Etapa 5', date: '2027-06-19', local: 'Arujá', pista: OUTRA },
    { n: 6, nome: 'Etapa 6', date: '2027-07-22', local: 'Paulínia', pista: PAU },
    { n: 7, nome: 'Etapa 7', date: '2027-08-26', local: 'Paulínia', pista: PAU },
    { n: 8, nome: 'Etapa 8', date: '2027-09-25', local: 'KNO', pista: KNO },
    { n: 9, nome: 'Etapa 9', date: '2027-10-23', local: 'KNO', pista: KNO },
    { n: 10, nome: 'Etapa 10', date: '2027-11-20', local: 'KNO', pista: KNO },
    { n: 11, nome: 'Grande Final', date: '2027-12-11', local: 'KNO', pista: KNO },
];

const novas2027 = CALENDARIO_2027.map(e => Object.assign({
    stage_number: e.n,
    name: e.nome,
    location: e.local + ' (A confirmar)',
    date: e.date,
    is_active: false,
    day_of_week: diaSemana(e.date),
    training_date: treino(e.date),
    period: fds(e.date) ? 'Diurna' : 'Noturna',
    time: fds(e.date) ? '08:00 às 12:00' : '19:00 às 22:00',
    tire: null,
    track_image_url: null,
}, e.pista));

// A Etapa 1 de 2026 virou a de 2027 quando a data foi trocada. Recoloca a
// original, com os dados que estavam no fallback do Calendar.tsx.
const etapa1de2026 = Object.assign({
    stage_number: 1, name: 'Etapa 1', location: 'KNO', date: '2026-02-28',
    is_active: false, day_of_week: 'Sábado', training_date: '21/02/26',
    period: 'Diurna', time: '08:00 às 12:00', tire: 'PNEU 01', track_image_url: null,
}, KNO);

const aplicar = process.argv.includes('--aplicar');

async function envia(url, metodo, body) {
    const r = await fetch(url, { method: metodo, headers: Object.assign({ Prefer: 'return=representation' }, H), body: JSON.stringify(body) });
    const txt = await r.text();
    if (!r.ok) throw new Error(metodo + ' ' + r.status + ': ' + txt);
    return JSON.parse(txt || '[]');
}

(async () => {
    const atual = await (await fetch(URL + '/rest/v1/stages?select=*', { headers: H })).json();
    const e1 = atual.find(s => s.date === '2027-02-27');
    const jaTem = new Set(atual.map(s => s.date));
    const faltam = novas2027.filter(e => !jaTem.has(e.date));
    const falta2026 = !jaTem.has(etapa1de2026.date);

    console.log('Hoje no banco: ' + atual.length + ' etapas.');
    console.log('1) Etapa 1/2027: local "' + (e1 && e1.location) + '" -> "KNO (A confirmar)"');
    console.log('2) Inserir ' + faltam.length + ' de 2027 (' + (novas2027.length - faltam.length) + ' ja existem):');
    for (const e of faltam) {
        console.log('   ' + String(e.stage_number).padStart(2) + ' ' + e.name.padEnd(13) + ' ' +
            e.date + ' ' + e.day_of_week.padEnd(8) + ' treino ' + e.training_date + '  ' + e.location);
    }
    console.log('3) Etapa 1 de 2026: ' + (falta2026 ? 'recriar' : 'ja existe, nada a fazer'));

    if (!aplicar) { console.log('\n(simulacao — rode com --aplicar para gravar)'); return; }
    if (!e1) throw new Error('Etapa 1 de 2027 nao encontrada; abortando.');

    const backup = path.join(__dirname, '..', '..', 'uploads', 'backup-stages-' + Date.now() + '.json');
    fs.writeFileSync(backup, JSON.stringify(atual, null, 2));
    console.log('\nBackup: ' + backup);

    await envia(URL + '/rest/v1/stages?id=eq.' + e1.id, 'PATCH', { location: 'KNO (A confirmar)', name: 'Etapa 1', stage_number: 1 });
    console.log('Etapa 1/2027 atualizada.');

    if (faltam.length > 0) {
        const criadas = await envia(URL + '/rest/v1/stages', 'POST', faltam);
        console.log(criadas.length + ' etapas de 2027 criadas.');
    }
    if (falta2026) {
        const [volta] = await envia(URL + '/rest/v1/stages', 'POST', [etapa1de2026]);
        console.log('Etapa 1 de 2026 recriada (' + volta.id + ').');
    }
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
