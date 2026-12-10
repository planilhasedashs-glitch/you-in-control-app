// You in Control App: telas + dados.
// Com config.js preenchido, usa o Supabase (login por link no e-mail, dados na nuvem, acesso pela assinatura da Kiwify).
// Sem config, roda em modo demonstração com os dados só neste navegador.
{
const CFG = window.YIC_CONFIG || {};
const NUVEM = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
const sb = NUVEM ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;

const LIM = 81000, K = 'yic-app-v1';
const MES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const MESL = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const CAT = {e:['Vendas no balcão','Encomendas','Delivery','Outras entradas'], s:['Ingredientes e materiais','Embalagens','Gás e energia','DAS','Transporte','Outras saídas']};
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = v => v.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const brl0 = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
const num = s => { const n = parseFloat(String(s).replace(/\./g,'').replace(',','.')); return isFinite(n) ? n : 0; };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const hoje = new Date(), ANO = hoje.getFullYear();
const nomeDe = em => em.split('@')[0].replace(/[._-]+/g,' ').replace(/\d+/g,'').trim().replace(/\b\w/g, c => c.toUpperCase());

let S = {user:null, lanc:[], prods:[], vencida:false, assin:null}, tipo = 'e', desfazer = null;

// ---------- dados ----------
const local = {
  ler(){ try { const x = JSON.parse(localStorage.getItem(K)); if (x) Object.assign(S, x); } catch(e){} },
  salvar(){ try { const {assin, ...r} = S; localStorage.setItem(K, JSON.stringify(r)); } catch(e){} }
};
const deLinha = r => ({id:r.id, t:r.tipo, d:r.data, v:+r.valor, desc:r.descricao, cat:r.categoria});
const db = {
  async carregar(u){
    S.user = {email:u.email, nome:nomeDe(u.email)};
    const [a, l, p] = await Promise.all([
      sb.from('assinaturas').select('*').maybeSingle(),
      sb.from('lancamentos').select('*').order('data'),
      sb.from('produtos').select('*').order('criado_em', {ascending:false})
    ]);
    if (l.error || p.error) erro(l.error || p.error);
    S.assin = a.data || null;
    S.lanc = (l.data || []).map(deLinha);
    S.prods = (p.data || []).map(r => ({id:r.id, nome:r.nome, pr:+r.preco, v:r.valores}));
  },
  async add(l){
    if (!NUVEM){ l.id = uid(); S.lanc.push(l); local.salvar(); return true; }
    const {data, error} = await sb.from('lancamentos').insert({tipo:l.t, data:l.d, valor:l.v, descricao:l.desc, categoria:l.cat}).select().single();
    if (error){ erro(error); return false; }
    S.lanc.push(deLinha(data)); return true;
  },
  async addVarios(ls){
    if (!NUVEM){ ls.forEach(l => l.id = uid()); S.lanc.push(...ls); local.salvar(); return true; }
    const {data, error} = await sb.from('lancamentos').insert(ls.map(l => ({tipo:l.t, data:l.d, valor:l.v, descricao:l.desc, categoria:l.cat}))).select();
    if (error){ erro(error); return false; }
    S.lanc.push(...data.map(deLinha)); return true;
  },
  async del(id){
    const i = S.lanc.findIndex(l => l.id === id); if (i < 0) return null;
    if (NUVEM){ const {error} = await sb.from('lancamentos').delete().eq('id', id); if (error){ erro(error); return null; } }
    const [r] = S.lanc.splice(i, 1); if (!NUVEM) local.salvar(); return r;
  },
  async salvarProd(p){
    if (!NUVEM){ S.prods = S.prods.filter(x => x.nome !== p.nome); S.prods.unshift(p); local.salvar(); return true; }
    const {data, error} = await sb.from('produtos').upsert({nome:p.nome, preco:+p.pr.toFixed(2), valores:p.v}, {onConflict:'user_id,nome'}).select().single();
    if (error){ erro(error); return false; }
    S.prods = S.prods.filter(x => x.nome !== p.nome); S.prods.unshift({id:data.id, nome:data.nome, pr:+data.preco, v:data.valores}); return true;
  },
  async delProd(i){
    const p = S.prods[i]; if (!p) return;
    if (NUVEM){ const {error} = await sb.from('produtos').delete().eq('id', p.id); if (error){ erro(error); return; } }
    S.prods.splice(i, 1); if (!NUVEM) local.salvar();
  },
  async apagarTudo(){
    if (NUVEM){
      const u = (await sb.auth.getUser()).data.user;
      const r1 = await sb.from('lancamentos').delete().eq('user_id', u.id);
      const r2 = await sb.from('produtos').delete().eq('user_id', u.id);
      if (r1.error || r2.error){ erro(r1.error || r2.error); return false; }
    }
    S.lanc = []; S.prods = []; if (!NUVEM) local.salvar(); return true;
  }
};
function erro(e){
  const m = String(e && e.message || e);
  toast(/row-level security|permission/i.test(m) ? 'Sua assinatura não está ativa: não foi possível salvar.' : 'Não foi possível salvar agora. Confira a internet e tente de novo.');
  console.error(e);
}

// ---------- acesso pela assinatura ----------
function temAcesso(){
  if (!NUVEM) return !S.vencida;
  const a = S.assin; if (!a) return false;
  if (a.status === 'ativa') return true;
  return a.status === 'atrasada' && (Date.now() - new Date(a.atualizado_em)) < 7 * 864e5;
}
function statusTxt(){
  if (!NUVEM) return S.vencida ? 'pagamento não aprovado (simulação)' : 'demonstração';
  const a = S.assin;
  if (!a) return 'nenhuma assinatura encontrada para este e-mail';
  if (a.status === 'ativa') return a.renova_em ? 'renova em ' + new Date(a.renova_em).toLocaleDateString('pt-BR') : 'ativa';
  return {atrasada:'pagamento atrasado', cancelada:'cancelada', reembolsada:'reembolsada'}[a.status] || a.status;
}

// ---------- exemplo ----------
function exemplo(){
  const fat = [3800,4100,4600,4300,5200,5600,5100,5900,6300,6800,7400,8200], L = [];
  for (let m = 0; m <= hoje.getMonth(); m++){
    const dias = new Date(ANO, m+1, 0).getDate(), ate = m === hoje.getMonth() ? hoje.getDate() : dias;
    const alvo = m === hoje.getMonth() ? fat[m] * ate / dias : fat[m];
    [['Vendas no balcão',.45,'Vendas da semana'],['Encomendas',.4,'Encomendas de festa'],['Delivery',.15,'Pedidos do delivery']]
      .forEach(([c,p,d],i) => L.push({t:'e', d:ymd(new Date(ANO,m,Math.min(ate,5+i*9))), v:Math.round(alvo*p), desc:d, cat:c}));
    [['Ingredientes e materiais',.34,'Mercado e atacado'],['Embalagens',.05,'Potes e tampas'],['Gás e energia',.03,'Gás e luz']]
      .forEach(([c,p,d],i) => L.push({t:'s', d:ymd(new Date(ANO,m,Math.min(ate,3+i*8))), v:Math.round(alvo*p), desc:d, cat:c}));
    if (ate >= 20) L.push({t:'s', d:ymd(new Date(ANO,m,20)), v:81.9, desc:'Guia DAS (valor de exemplo)', cat:'DAS'});
  }
  return L;
}

// ---------- navegação ----------
const TELAS = ['inicio','lancamentos','preco','conta'];
function ir(){
  if (!S.user){ $('login').style.display = 'grid'; $('app').style.display = 'none'; return; }
  $('login').style.display = 'none'; $('app').style.display = 'block';
  const h = location.hash.slice(1), t = TELAS.includes(h) ? h : 'inicio';
  TELAS.forEach(n => $('t-'+n).classList.toggle('on', n === t));
  document.querySelectorAll('nav a').forEach(a => { if (a.getAttribute('href') === '#'+t) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
  tudo();
  if (!temAcesso()) bloqueio();
}
addEventListener('hashchange', ir);

// ---------- início ----------
const doAno = () => S.lanc.filter(l => l.d.startsWith(ANO+'-'));
function inicio(){
  const fat = doAno().filter(l => l.t === 'e').reduce((a,l) => a+l.v, 0), pct = fat / LIM;
  const dia = Math.floor((hoje - new Date(ANO,0,1)) / 864e5) + 1, nd = (new Date(ANO,11,31) - new Date(ANO,0,1)) / 864e5 + 1;
  const proj = fat / dia * nd;
  $('ola').textContent = 'Olá' + (S.user.nome ? ', ' + S.user.nome : '') + '!';
  $('titulo').textContent = pct < 1 ? `Você já usou ${Math.round(pct*100)}% do limite do MEI em ${ANO}` : `Você passou ${brl0(fat-LIM)} do limite do MEI`;
  $('gPct').textContent = Math.round(pct*100) + '%'; $('gLim').textContent = brl0(LIM);
  const arc = $('gArc'); arc.setAttribute('stroke-dasharray', Math.min(pct,1)*100 + ' 100'); arc.setAttribute('stroke', pct >= 1 ? 'var(--red)' : 'var(--acc)');
  const a = Math.PI * (1 - Math.min(proj/LIM, 1)); $('gProj').setAttribute('cx', 120 + 100*Math.cos(a)); $('gProj').setAttribute('cy', 130 - 100*Math.sin(a));
  $('kFat').textContent = brl0(fat); $('kFalta').textContent = fat < LIM ? brl0(LIM-fat) : 'R$ 0'; $('kProj').textContent = brl0(proj);
  const m = $('kMsg');
  if (!fat){ m.className = 'alerta'; m.textContent = 'Lance suas vendas para ver o limite e a projeção do ano.'; }
  else if (proj > LIM*1.2){ m.className = 'alerta ruim'; m.textContent = 'No ritmo atual você passa de R$ 97.200 e deixa de ser MEI desde janeiro. Converse com seu contador agora.'; }
  else if (proj > LIM){ m.className = 'alerta ruim'; m.textContent = `No ritmo atual você fecha o ano ${brl0(proj-LIM)} acima do limite. Planeje os próximos meses.`; }
  else { m.className = 'alerta'; m.textContent = `No ritmo atual você fecha o ano com ${brl0(proj)}: dentro do limite, com folga de ${brl0(LIM-proj)}.`; }
  const pre = ANO + '-' + String(hoje.getMonth()+1).padStart(2,'0'), mes = S.lanc.filter(l => l.d.startsWith(pre));
  const e = mes.filter(l => l.t === 'e').reduce((a,l) => a+l.v, 0), s = mes.filter(l => l.t === 's').reduce((a,l) => a+l.v, 0);
  $('tMes').textContent = MESL[hoje.getMonth()] + ' até agora'; $('mE').textContent = brl0(e); $('mS').textContent = brl0(s);
  $('mR').textContent = brl0(e-s); $('mR').style.color = e-s < 0 ? 'var(--red)' : '';
  barras();
}
function barras(){
  const s = $('gBarras'), W = s.clientWidth, H = s.clientHeight; if (!W) return;
  const v = MES.map((_,i) => doAno().filter(l => l.t === 'e' && +l.d.slice(5,7) === i+1).reduce((a,l) => a+l.v, 0));
  const top = Math.max(LIM/12*1.3, ...v) * 1.1, pb = 28, pl = W < 520 ? 8 : 52, cw = (W-pl-8)/12, y = x => H-pb-(H-pb-10)*x/top;
  let g = '';
  if (W >= 520) [0,.5,1].forEach(f => { const yy = y(top*f/1.1); g += `<text x="${pl-8}" y="${yy+4}" text-anchor="end" font-size="12" fill="var(--mu)">${Math.round(top*f/1.1/1000)} mil</text>`; });
  v.forEach((x,i) => { const bx = pl+i*cw+cw*.18, bw = cw*.64, by = y(x);
    if (x > 0) g += `<rect x="${bx}" y="${by}" width="${bw}" height="${H-pb-by}" rx="${Math.min(6,bw/3)}" fill="${i === hoje.getMonth() ? 'var(--accd)' : 'var(--acc)'}"/>`;
    g += `<text x="${bx+bw/2}" y="${H-8}" text-anchor="middle" font-size="12" fill="var(--mu)">${W < 420 ? MES[i][0] : MES[i]}</text>`; });
  g += `<line x1="${pl}" x2="${W-8}" y1="${y(LIM/12)}" y2="${y(LIM/12)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="6 5"/>`;
  s.innerHTML = g;
}
const roB = new ResizeObserver(barras); roB.observe($('gBarras'));

// ---------- lançamentos ----------
function cats(){ $('iCat').innerHTML = CAT[tipo].map(c => `<option>${c}</option>`).join(''); }
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => { tipo = b.dataset.t; document.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', x === b)); cats(); });
$('fLanc').onsubmit = async e => {
  e.preventDefault(); const v = num($('iVal').value); if (v <= 0){ $('iVal').focus(); return; }
  if (!temAcesso()){ bloqueio(); return; }
  const b = e.submitter; if (b) b.disabled = true;
  const ok = await db.add({t:tipo, d:$('iData').value, v, desc:$('iDesc').value.trim(), cat:$('iCat').value});
  if (b) b.disabled = false;
  if (ok){ $('iDesc').value = ''; $('iVal').value = ''; toast('Lançamento salvo'); tudo(); }
};
function meses(){
  const ms = [...new Set(S.lanc.map(l => l.d.slice(0,7)))].sort().reverse(), atual = $('fMes').value || ANO + '-' + String(hoje.getMonth()+1).padStart(2,'0');
  $('fMes').innerHTML = '<option value="">Todos</option>' + ms.map(m => `<option value="${m}">${MESL[+m.slice(5)-1]} ${m.slice(0,4)}</option>`).join('');
  $('fMes').value = ms.includes(atual) ? atual : '';
}
function lista(){
  const m = $('fMes').value, q = $('fBusca').value.trim().toLowerCase();
  const L = S.lanc.filter(l => (!m || l.d.startsWith(m)) && (!q || (l.desc + ' ' + l.cat).toLowerCase().includes(q))).sort((a,b) => b.d.localeCompare(a.d));
  const e = L.filter(l => l.t === 'e').reduce((a,l) => a+l.v, 0), s = L.filter(l => l.t === 's').reduce((a,l) => a+l.v, 0);
  $('lE').textContent = brl0(e); $('lS').textContent = brl0(s); $('lR').textContent = brl0(e-s);
  $('lista').innerHTML = L.length ? L.map(l => `<div class="item"><span class="dt">${l.d.slice(8)}/${l.d.slice(5,7)}</span><span class="ds">${esc(l.desc)}<small>${esc(l.cat)}</small></span><span class="vl ${l.t}">${l.t === 'e' ? '+' : '−'} ${brl(l.v)}</span><button class="x" data-id="${esc(l.id)}" aria-label="Apagar ${esc(l.desc)}">×</button></div>`).join('')
    : '<p class="nota">Nenhum lançamento aqui ainda. Use o formulário para lançar a primeira venda.</p>';
}
$('lista').onclick = async e => {
  const b = e.target.closest('.x'); if (!b) return;
  const r = await db.del(b.dataset.id); if (!r) return; tudo();
  toast('Lançamento apagado', async () => { const {id, ...sem} = r; if (await db.add(sem)) tudo(); });
};
$('fMes').onchange = lista; $('fBusca').oninput = lista;
function tsv(){
  return ['Data\tTipo\tDescrição\tCategoria\tValor', ...[...S.lanc].sort((a,b) => a.d.localeCompare(b.d)).map(l =>
    [l.d.split('-').reverse().join('/'), l.t === 'e' ? 'Entrada' : 'Saída', l.desc, l.cat, (l.t === 'e' ? l.v : -l.v).toFixed(2).replace('.',',')].join('\t'))].join('\n');
}
async function copiar(){
  const t = tsv();
  try { await navigator.clipboard.writeText(t); toast('Copiado: cole no Excel ou no Google Planilhas'); }
  catch(e){
    modal(`<h2>Copiar para o Excel</h2><p class="nota" style="margin:0">Selecione tudo abaixo (Ctrl+A), copie e cole numa planilha.</p><textarea readonly>${esc(t)}</textarea><button class="btn p" data-f>Fechar</button>`);
    const ta = document.querySelector('#veuC textarea'); ta.focus(); ta.select();
  }
}
$('bCopiar').onclick = copiar; $('bCopiar2').onclick = copiar;

// ---------- preço ----------
const P = ['pMat','pRend','pEmb','pGas','pHoras','pHora','pTaxa','pMarg'];
function preco(){
  const [mat,rend,emb,gas,horas,hora,taxa,marg] = P.map(i => num($(i).value)), r = Math.max(rend, 1);
  const custo = (mat+gas)/r + emb, mo = horas*hora/r, base = custo + mo, den = 1 - taxa/100 - marg/100;
  $('rNome').textContent = ($('pNome').value || 'Produto') + ' · preço por unidade';
  if (den <= .05){ $('rPreco').textContent = '—'; $('rLucro').textContent = 'Taxa + lucro passam de 95%: diminua o lucro desejado.'; $('rBarra').innerHTML = ''; $('rLeg').innerHTML = ''; return 0; }
  const pr = base/den, tx = pr*taxa/100, lu = pr*marg/100;
  $('rPreco').textContent = brl(pr); $('rLucro').textContent = `Lucro de ${brl(lu)} por unidade, ${brl(lu*r)} por lote, já pagando a sua hora.`;
  const parts = [['Materiais e embalagem',custo,'var(--mu)'],['Sua hora',mo,'var(--accd)'],['Taxa da maquininha',tx,'var(--line)'],['Lucro',lu,'var(--acc)']];
  $('rBarra').innerHTML = parts.map(([n,v,c]) => `<i style="width:${v/pr*100}%;background:${c}" title="${n}"></i>`).join('');
  $('rLeg').innerHTML = parts.map(([n,v,c]) => `<div><span><i style="background:${c}"></i>${n}</span><b>${brl(v)}</b></div>`).join('');
  return pr;
}
$('fPreco').oninput = preco;
$('bSalvarP').onclick = async () => {
  const pr = preco(); if (!pr) return; if (!temAcesso()){ bloqueio(); return; }
  if (await db.salvarProd({nome:$('pNome').value.trim() || 'Produto', pr, v:P.map(i => $(i).value)})){ prods(); toast('Produto salvo'); }
};
function prods(){
  $('prods').innerHTML = S.prods.length ? S.prods.map((p,i) => `<div class="item" style="grid-template-columns:minmax(0,1fr) auto auto"><button class="btn" data-i="${i}" style="justify-content:start;border:0;padding:0;height:auto;background:none">${esc(p.nome)}</button><span class="vl e">${brl(p.pr)}</span><button class="x" data-del="${i}" aria-label="Apagar ${esc(p.nome)}">×</button></div>`).join('')
    : '<p class="nota">Salve um produto para comparar preços depois.</p>';
}
$('prods').onclick = async e => {
  const a = e.target.closest('[data-i]'), d = e.target.closest('[data-del]');
  if (a){ const p = S.prods[+a.dataset.i]; $('pNome').value = p.nome; P.forEach((id,k) => $(id).value = p.v[k] ?? ''); preco(); }
  if (d){ await db.delProd(+d.dataset.del); prods(); }
};

// ---------- conta ----------
function conta(){
  const ok = temAcesso();
  $('cPlano').textContent = CFG.plano || 'Plano Fundador';
  $('cStatus').textContent = (CFG.preco || 'R$ 14,90 por mês') + ' · ' + statusTxt();
  $('cStatus').previousSibling && ($('cStatus').parentNode.firstChild.textContent = '');
  $('cChip').textContent = ok ? (NUVEM ? 'Ativo' : 'Demonstração') : 'Sem acesso';
  $('chipPlano').textContent = !NUVEM ? 'Modo demonstração' : ok ? (CFG.plano || 'Plano') + ' ativo' : 'Assinatura inativa';
  $('cEmail').textContent = 'Conta: ' + S.user.email;
  $('cDados').textContent = NUVEM ? 'Tudo fica salvo na nuvem a cada lançamento e aparece no celular e no computador. Só você vê os seus números.'
    : 'Modo demonstração: os dados ficam só neste navegador. Na versão com assinatura, tudo fica salvo na nuvem.';
  $('bVencer').style.display = NUVEM ? 'none' : '';
  $('bExemplo').style.display = NUVEM && S.lanc.length ? 'none' : '';
  $('bConta').style.display = NUVEM ? '' : 'none';
  const g = $('bGerenciar'); g.style.display = CFG.checkoutUrl ? '' : 'none'; g.href = CFG.checkoutUrl || '#';
}
function bloqueio(){
  const sem = NUVEM && !S.assin;
  const link = CFG.checkoutUrl ? `<a class="btn p" href="${esc(CFG.checkoutUrl)}" target="_blank" rel="noopener">${sem ? 'Assinar agora' : 'Renovar assinatura'}</a>` : '';
  modal(sem
    ? `<h2>Falta a assinatura</h2><p class="nota" style="margin:0">Não encontramos uma assinatura para <b>${esc(S.user.email)}</b>. Entre com o mesmo e-mail da compra, ou assine para começar.</p>${link}<button class="btn" id="mRever">Já assinei: conferir de novo</button><button class="btn" id="mSair">Entrar com outro e-mail</button>`
    : `<h2>Sua assinatura não está ativa</h2><p class="nota" style="margin:0">${NUVEM ? 'O último pagamento não foi aprovado ou a assinatura foi cancelada.' : 'Simulação de pagamento não aprovado.'} Seus dados continuam guardados: renove para voltar a lançar, ou copie tudo para uma planilha.</p>${NUVEM ? link + '<button class="btn" id="mRever">Já renovei: conferir de novo</button>' : '<button class="btn p" id="mRenovar">Renovar assinatura (simulação)</button>'}<button class="btn" id="mCopiar">Copiar meus dados para o Excel</button>`, true);
}
document.addEventListener('click', async e => {
  const id = e.target.id;
  if (id === 'mRenovar'){ S.vencida = false; local.salvar(); fechar(); conta(); toast('Assinatura renovada'); }
  if (id === 'mCopiar'){ fechar(); await copiar(); setTimeout(() => { if (!temAcesso() && $('veu').style.display !== 'grid') bloqueio(); }, 1500); }
  if (id === 'mRever'){ const u = (await sb.auth.getUser()).data.user; if (u){ await db.carregar(u); fechar(); ir(); if (temAcesso()) toast('Assinatura ativa. Bem-vindo!'); } }
  if (id === 'mSair'){ fechar(); sair(); }
  if (id === 'mSim'){ if (await db.apagarTudo()){ fechar(); tudo(); toast('Dados apagados'); } }
  if (id === 'mContaSim'){ const {error} = await sb.rpc('apagar_minha_conta'); if (error){ erro(error); return; } fechar(); await sb.auth.signOut(); S.user = null; location.hash = ''; ir(); }
});
$('bVencer').onclick = () => { S.vencida = true; local.salvar(); conta(); bloqueio(); };
$('bExemplo').onclick = async () => {
  if (!temAcesso()){ bloqueio(); return; }
  const old = S.lanc.slice(); if (!NUVEM) S.lanc = [];
  if (await db.addVarios(exemplo())){ tudo(); if (!NUVEM) toast('Exemplo carregado', () => { S.lanc = old; local.salvar(); tudo(); }); else toast('Exemplo carregado'); }
};
$('bApagar').onclick = () => modal(`<h2>Apagar todos os seus lançamentos?</h2><p class="nota" style="margin:0">Todos os lançamentos e produtos salvos serão apagados. Isso não pode ser desfeito.</p><div class="linha"><button class="btn r" id="mSim">Apagar tudo</button><button class="btn" data-f>Cancelar</button></div>`);
$('bConta').onclick = () => modal(`<h2>Apagar sua conta?</h2><p class="nota" style="margin:0">Apaga o seu acesso e todos os seus dados. A assinatura na Kiwify precisa ser cancelada lá. Isso não pode ser desfeito.</p><div class="linha"><button class="btn r" id="mContaSim">Apagar minha conta</button><button class="btn" data-f>Cancelar</button></div>`);
async function sair(){ if (NUVEM) await sb.auth.signOut(); S.user = null; if (!NUVEM) local.salvar(); location.hash = ''; ir(); }
$('bSair').onclick = sair;

// ---------- login ----------
$('fLogin').onsubmit = async e => {
  e.preventDefault(); const em = $('lEmail').value.trim().toLowerCase(), msg = $('lMsg');
  if (!NUVEM){ S.user = {email:em, nome:nomeDe(em)}; local.salvar(); location.hash = 'inicio'; ir(); return; }
  $('bEntrar').disabled = true;
  const {error} = await sb.auth.signInWithOtp({email:em, options:{emailRedirectTo: location.origin + location.pathname}});
  $('bEntrar').disabled = false; msg.style.display = 'block';
  if (error){ msg.className = 'alerta ruim'; msg.textContent = 'Não deu para enviar o link agora. Espere um minuto e tente de novo.'; }
  else { msg.className = 'alerta'; msg.textContent = `Pronto! Abra o e-mail enviado para ${em} e toque no link para entrar. Confira também o spam.`; }
};
$('bDemo').onclick = () => {
  if (NUVEM){ location.href = location.pathname + '?demo#inicio'; return; }
  S.user = {email:'teste@youincontrol.app', nome:'Carlos'}; if (!S.lanc.length){ S.lanc = exemplo().map(l => ({...l, id:uid()})); }
  local.salvar(); location.hash = 'inicio'; ir();
};

// ---------- utilidades ----------
let tt;
function toast(t, undo){ $('tTxt').textContent = t; desfazer = undo || null; $('tDesf').style.display = undo ? '' : 'none'; $('toast').style.display = 'flex'; clearTimeout(tt); tt = setTimeout(() => $('toast').style.display = 'none', 5000); }
$('tDesf').onclick = () => { if (desfazer) desfazer(); desfazer = null; $('toast').style.display = 'none'; };
let preso = false;
function modal(h, trava){ $('veuC').innerHTML = h; $('veu').style.display = 'grid'; preso = !!trava; }
function fechar(){ $('veu').style.display = 'none'; preso = false; }
$('veu').onclick = e => { if (e.target.closest('[data-f]') || (e.target.id === 'veu' && !preso)) fechar(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !preso) fechar(); });
function tudo(){ inicio(); meses(); lista(); prods(); conta(); }

// ---------- início do app ----------
$('iData').value = ymd(hoje); cats(); preco();
if (!NUVEM){ $('lNota').textContent = 'Modo demonstração: qualquer e-mail entra e os dados ficam só neste navegador.'; $('bEntrar').textContent = 'Entrar'; }
(async () => {
  if (!NUVEM){ local.ler(); ir(); return; }
  $('bDemo').style.display = 'none';
  const {data:{session}} = await sb.auth.getSession();
  if (session) await db.carregar(session.user);
  ir();
  sb.auth.onAuthStateChange(async (ev, s) => {
    if (ev === 'SIGNED_IN' && s && (!S.user || S.user.email !== s.user.email)){ await db.carregar(s.user); if (!location.hash) location.hash = 'inicio'; ir(); }
    if (ev === 'SIGNED_OUT'){ S.user = null; ir(); }
  });
})();
}
