(function(){
'use strict';
/* ============================================================
   Mapa de Projetos e Políticas do MDA em Sergipe
   Dados: data/projetos.js, data/politicas.js, data/meta.js
   ============================================================ */
const geojson = window.MUNICIPIOS_GEOJSON;
const MAPD = window.MAP_DATA;
const POL = window.POLITICAS || { meta:{}, dados:{} };
const META = window.META || {};
const porMun = MAPD.municipios;
const centroids = MAPD.centroids;
const semMun = MAPD.programas_sem_municipio || [];
const REF = META.ano_ref || 2025;
const ACESS = { letra:'normal', contraste:'normal' };
try { Object.assign(ACESS, JSON.parse(localStorage.getItem('mda-se-acess')||'{}')); } catch(e){}
function aplicarAcess(){
  document.body.classList.toggle('letra-grande', ACESS.letra==='grande');
  document.body.classList.toggle('letra-maior', ACESS.letra==='maior');
  document.body.classList.toggle('alto-contraste', ACESS.contraste==='alto');
  try { localStorage.setItem('mda-se-acess', JSON.stringify(ACESS)); } catch(e){}
}
const reduzMov = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const TERRS = META.territorios || ['Alto Sertão','Baixo São Francisco','Sertão Ocidental','Sul Sergipano'];
const FORA = 'Fora dos territórios da cidadania';

const pt = (a,b)=>a.localeCompare(b,'pt-BR');
const allNames = geojson.features.map(f=>f.properties.NM_MUN).sort(pt);
const D = n => POL.dados[n] || { proinf:[],gs:[],pronaf:[],paa:[],fomento:[],proagro:[],pncf:[],pncf_com:[],assent:{n:0,cap:0,ha:0,lista:[]},quilombola:[] };
const terrOf = n => { const t = (POL.dados[n]||{}).territorio; return (t && TERRS.includes(t)) ? t : FORA; };
const byId = (a,b)=>parseInt(a.id.slice(1))-parseInt(b.id.slice(1));
const projById = {};
Object.values(porMun).flat().forEach(p=>{ if(!projById[p.id]) projById[p.id]=p; });
const projetos = Object.values(projById).sort(byId);

/* ---------- formatação ---------- */
const nf = new Intl.NumberFormat('pt-BR');
const nf1 = new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
const brl = v => v==null ? '–' : 'R$ ' + new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const brlShort = v => {
  if (v==null) return '–';
  if (Math.abs(v)>=1e9) return 'R$ '+nf1.format(v/1e9)+' bi';
  if (Math.abs(v)>=1e6) return 'R$ '+nf1.format(v/1e6)+' mi';
  if (Math.abs(v)>=1e3) return 'R$ '+nf1.format(v/1e3)+' mil';
  return 'R$ '+nf.format(Math.round(v));
};
const num = v => v==null ? '–' : nf.format(v);
const dec = v => v==null ? '–' : nf1.format(v);
const pct = v => (v*100<0.1 ? '<0,1' : nf1.format(v*100)) + '%';
const sum = (arr,k)=>arr.reduce((a,r)=>a+(r[k]||0),0);
const esc = t => String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pick = (arr,ano,k)=>{ const r = arr.find(x=>x.ano===ano); return r ? (r[k]||0) : 0; };
const lastRow = (arr,pred)=>{ const l = arr.filter(pred); return l.length ? l[l.length-1] : null; };
const el = id => document.getElementById(id);

/* ---------- vigência e estágio ---------- */
const parseBR = s => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s||''); return m ? new Date(+m[3],+m[2]-1,+m[1]) : null; };
function vigStatus(p){
  if (p.estagio==='Encerrado') return null;
  const f = parseBR(p.vig_fim); if (!f) return null;
  const h = new Date(); h.setHours(0,0,0,0);
  const d = Math.round((f-h)/864e5);
  if (d<0) return { k:'vencida', txt:`Vigência vencida em ${p.vig_fim}` };
  if (d<=90) return { k:'90', txt:`Vence em ${d} dia${d!==1?'s':''} (${p.vig_fim})` };
  return { k:'vigente', txt:`Vigente até ${p.vig_fim}` };
}
const stClass = e => 'st-' + norm(e).replace(/[^a-z]+/g,'-');
const estagioDe = p => p.estagio || 'Não informado';
function vigenciaTxt(p){
  if (!p.vig_ini && !p.vig_fim) return '';
  if (p.vig_ini && p.vig_fim) return `${p.vig_ini} a ${p.vig_fim}`;
  return p.vig_fim ? `até ${p.vig_fim}` : `a partir de ${p.vig_ini}`;
}

/* ---------- filtros ---------- */
const SEM_ANO = 'Sem ano informado';
function anoDe(p){
  const m = /\/(20\d\d)-\d\d/.exec(p.processo||'') || /\/(20\d\d)\b/.exec(p.instrumento||'');
  return m ? m[1] : SEM_ANO;
}
const F = { ano:new Set(), politica:new Set() };
/* política pública: o município precisa ter registro em pelo menos uma das políticas marcadas */
const POLITICAS_FILTRO = [
  ['CAF','Cadastro da Agricultura Familiar (CAF)', d=>d.caf && d.caf.pf>0],
  ['Proinf','Infraestrutura nos territórios rurais (Proinf)', d=>(d.proinf||[]).length>0],
  ['Garantia-Safra','Garantia-Safra', d=>(d.gs||[]).length>0],
  ['Pronaf','Crédito rural (Pronaf)', d=>(d.pronaf||[]).length>0],
  ['PAA','Compra de alimentos (PAA)', d=>(d.paa||[]).length>0],
  ['Fomento Rural','Fomento Rural', d=>(d.fomento||[]).length>0],
  ['Proagro','Seguro do crédito rural (Proagro)', d=>(d.proagro||[]).length>0],
  ['Crédito Fundiário','Crédito Fundiário (PNCF)', d=>(d.pncf||[]).length>0 || (d.pncf_com||[]).length>0],
  ['Assentamentos','Assentamentos da reforma agrária (Incra)', d=>d.assent && d.assent.n>0],
  ['Quilombolas','Territórios quilombolas', d=>(d.quilombola||[]).length>0]
];
const munTemPol = n => { const d = D(n); return POLITICAS_FILTRO.some(([k,,f])=>F.politica.has(k) && f(d)); };
const munPassaPol = n => !F.politica.size || munTemPol(n);
function passa(p,mun){
  if (mun && !munPassaPol(mun)) return false;
  if (F.ano.size && !F.ano.has(anoDe(p))) return false;
  return true;
}
const visiveis = mun => (porMun[mun]||[]).filter(p=>passa(p,mun));
const filtrosAtivos = () => Object.values(F).reduce((a,s)=>a+s.size,0);
const munComProjeto = () => allNames.filter(n=>visiveis(n).length>0);

/* ---------- cor do mapa: projetos do MDA por município ---------- */
const lastAcum = n => { const r = lastRow(D(n).fomento,x=>x.acum!=null); return r ? r.acum : 0; };
let mostrarPins = false;
const COR_TERR = ['#FFD000','#7A93FF','#5CC05C','#FF9A52'];
const COR_FORA = '#D3D8E6';
const corTerr = n => { const t = terrOf(n); const i = TERRS.indexOf(t); return i<0 ? COR_FORA : COR_TERR[i % COR_TERR.length]; };

/* ---------- mapa ---------- */
const map = L.map('map',{ zoomControl:false, minZoom:7, attributionControl:true, zoomSnap:0.25 }).setView([-10.55,-37.4],8.4);
map.attributionControl.setPrefix('Leaflet');
L.control.zoom({ position:'bottomright' }).addTo(map);
let geoLayer, markerLayer = L.layerGroup().addTo(map);
const layerPorNome = {};
let destaque = null;   // { nome, set:Set, id }

function styleFeature(f){
  const n = f.properties.NM_MUN;
  let fill, op, stroke, w = 1;
  fill = corTerr(n); op = 0.85; stroke = ACESS.contraste==='alto' ? '#000' : '#5B6BB0'; w = ACESS.contraste==='alto' ? 1.5 : 1;
  if (F.politica.size && !munPassaPol(n)){ op = 0.18; stroke = '#B8BFD6'; }
  else if (F.politica.size){ stroke = '#183EFF'; w = 2; op = 0.95; }
  if (destaque){
    if (destaque.set.has(n)){ stroke = '#183EFF'; w = 3; op = 1; }
    else op = op*0.35;
  }
  return { fillColor:fill, fillOpacity:op, color:stroke, weight:w };
}
function tooltipDe(n){
  const v = visiveis(n).length;
  let t = esc(n) + (v ? ` (${v} projeto${v>1?'s':''})` : '');
  return t;
}
geoLayer = L.geoJSON(geojson,{
  style:styleFeature,
  onEachFeature:(f,layer)=>{
    const n = f.properties.NM_MUN;
    layerPorNome[n] = layer;
    layer.on({
      mouseover:e=>{ e.target.setStyle({ weight:3, color:'#0F2BB5' }); e.target.bringToFront(); },
      mouseout:e=>geoLayer.resetStyle(e.target),
      click:()=>openDialog(n)
    });
    layer.bindTooltip(()=>tooltipDe(n),{ sticky:true, direction:'top', className:'muni-tooltip' });
  }
}).addTo(map);

/* ---------- perímetros dos assentamentos (SIGEF/Incra) ---------- */
const ASS = window.ASSENTAMENTOS_GEOJSON || { features: [] };
const assentPorCod = {};
let assentLigado = false;
const statusTxt = t => String(t||'').toLowerCase().replace(/_/g,' ').replace(/;/g,',');
function assentPopup(p){
  const l = (r,v)=> v==null||v==='' ? '' : `<tr><th>${r}</th><td>${v}</td></tr>`;
  return `<div class="ass-pop"><div class="ass-pop-t">${esc(p.nome)}</div>
    <div class="ass-pop-m">${esc(p.municipio)}${p.cod?' · '+esc(p.cod):''}</div>
    <table>${l('Tipo',esc(p.tipo))}${l('Fase',esc(p.fase))}${l('Criação',esc(p.criacao))}
    ${l('Famílias (capacidade)',p.cap!=null?nf1.format(p.cap):null)}${l('Área declarada (Incra)',p.ha_incra!=null?nf1.format(p.ha_incra)+' ha':null)}
    ${l('Área do perímetro',p.ha_mapa!=null?nf1.format(p.ha_mapa)+' ha':null)}${l('Situação no SIGEF',esc(statusTxt(p.status)))}</table>
    ${p.na_relacao?'':'<p class="ass-pop-n">Perímetro presente no SIGEF, sem correspondência encontrada na relação de projetos do Incra.</p>'}
    <button class="ass-pop-b" data-mun="${esc(p.municipio)}">Ver município</button></div>`;
}
const assentLayer = L.geoJSON(ASS,{
  style:{ color:'#006400', weight:1.2, fillColor:'#00D000', fillOpacity:0.55 },
  onEachFeature:(f,layer)=>{
    if (f.properties.cod) assentPorCod[f.properties.cod] = layer;
    layer.bindTooltip(f.properties.nome,{ sticky:true, direction:'top', className:'muni-tooltip' });
    layer.bindPopup(assentPopup(f.properties),{ maxWidth:300 });
    layer.on('mouseover',()=>layer.setStyle({ weight:2.6, color:'#003D00' }));
    layer.on('mouseout',()=>assentLayer.resetStyle(layer));
  }
});
map.on('popupclose',()=>el('legend').classList.remove('oculta'));
map.on('popupopen',e=>{
  el('legend').classList.add('oculta');
  const b = e.popup.getElement().querySelector('.ass-pop-b');
  if (b) b.addEventListener('click',()=>{ map.closePopup(); openDialog(b.dataset.mun,'pol'); });
});
function ligarAssent(on){
  assentLigado = on;
  if (on) { assentLayer.addTo(map); } else map.removeLayer(assentLayer);
  const cb = el('toggleAssent'); if (cb) cb.checked = on;
}
function mostrarAssentamento(cod){
  const layer = assentPorCod[cod]; if (!layer) return;
  if (!assentLigado) ligarAssent(true);
  fecharModal();
  map.flyToBounds(layer.getBounds(),{ maxZoom:13, duration:reduzMov?0:.7 });
  map.once('moveend',()=>layer.openPopup());
}

function desenharMarcadores(){
  markerLayer.clearLayers();
  if (!mostrarPins) return;
  allNames.forEach(n=>{
    const ps = visiveis(n); if (!ps.length) return;
    const c = centroids[n]; if (!c) return;
    const k = ps.length;
    const tam = k>1 ? 30 : 24;
    const prov = ps.every(p=>p.aprox || p.estagio==='Em seleção');
    const icon = L.divIcon({
      className:'proj-marker',
      html:`<div style="background:#009600;color:#fff;border:2px ${prov?'dashed':'solid'} #FFD000;border-radius:50%;width:${tam}px;height:${tam}px;display:flex;align-items:center;justify-content:center;font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,.4);">${k}</div>`,
      iconSize:[tam,tam], iconAnchor:[tam/2,tam/2]
    });
    const m = L.marker(c,{ icon, keyboard:false }).addTo(markerLayer);
    m.on('click',()=>openDialog(n));
    m.bindTooltip(n,{ direction:'top', offset:[0,-14] });
  });
}

function legenda(){
  let h = `<div class="legend-title">Territórios da Cidadania</div>` + [...TERRS,FORA].map((t,i)=>{
    const c = TERRS.includes(t) ? COR_TERR[i % COR_TERR.length] : COR_FORA, q = allNames.filter(n=>terrOf(n)===t).length;
    return `<div class="row"><span class="sw" style="background:${c}"></span> ${esc(t)} (${q})</div>`; }).join('');
  if (mostrarPins) h += `<div class="row"><span class="sw" style="background:#009600;border-radius:50%"></span> Nº de projetos no município</div>
      <div class="row"><span class="sw" style="background:#009600;border:2px dashed #FFD000;border-radius:50%"></span> Só projetos em seleção ou de localização aproximada</div>`;
  h += `<label class="legend-toggle"><input type="checkbox" id="togglePins" ${mostrarPins?'checked':''}> Mostrar o nº de projetos em cada município</label>`;
  h += `<label class="legend-toggle sem-borda"><input type="checkbox" id="toggleAssent" ${assentLigado?'checked':''}><span class="sw" style="background:#00D000;border:1px solid #006400"></span> Assentamentos com perímetro (SIGEF/Incra)</label>`;
  el('legend').innerHTML = h;
}

function atualizarEstatisticas(){
  const mun = munComProjeto();
  const ids = new Set(); mun.forEach(n=>visiveis(n).forEach(p=>ids.add(p.id)));
  const fc = el('filtroCount'); const fa = filtrosAtivos();
  fc.hidden = !fa; fc.textContent = fa;
  // faixas de aviso
  let h = '';
  if (F.politica.size){
    const q = allNames.filter(munPassaPol).length, nomes = POLITICAS_FILTRO.filter(x=>F.politica.has(x[0])).map(x=>x[1]).join(', ');
    h += `<div class="chip"><span><b>${q}</b> município${q!==1?'s':''} com registro em: ${esc(nomes)}</span><button data-act="limpar">Limpar</button></div>`;
  }
  if (F.ano.size) h += `<div class="chip"><span>Filtro por ano: <b>${ids.size}</b> projeto${ids.size!==1?'s':''} em ${mun.length} município${mun.length!==1?'s':''}</span><button data-act="limpar">Limpar</button></div>`;
  if (destaque) h += `<div class="chip azul"><span>Destacando: <b>${esc(destaque.nome)}</b> (${destaque.set.size} município${destaque.set.size!==1?'s':''})</span><button data-act="semdestaque">Remover</button></div>`;
  el('chips').innerHTML = h;
}
function refresh(){
  geoLayer.setStyle(styleFeature);
  desenharMarcadores();
  legenda();
  atualizarEstatisticas();
  syncUrl();
}

function setDestaque(nome, nomes, id){
  destaque = { nome, set:new Set(nomes), id:id||null };
  const ls = nomes.map(n=>layerPorNome[n]).filter(Boolean);
  if (ls.length){ try{ map.fitBounds(L.featureGroup(ls).getBounds(),{ padding:[50,50], maxZoom:10 }); }catch(e){} }
  refresh();
}
function limparDestaque(){ destaque = null; refresh(); }

/* ---------- URL (link direto) ---------- */
let munAberto = null;
function syncUrl(){
  try{
    const q = new URLSearchParams();
    if (munAberto) q.set('m', munAberto);
    if (destaque && destaque.id) q.set('p', destaque.id);
    const s = q.toString();
    history.replaceState(null,'', location.pathname + (s ? '?'+s : ''));
  }catch(e){}
}

/* ---------- diálogo ---------- */
const overlay = el('overlay'), dTitle = el('dialogTitle'), dMeta = el('dialogMeta'), dBody = el('dialogBody'), dAct = el('dialogActions');
const dlg = overlay.querySelector('.dialog');
let ctx = null;   // contexto do diálogo atual (para reabrir ao mudar filtros)
function abrirModal(titulo, meta, html, opc){
  opc = opc || {};
  if (!opc.mun) munAberto = null;
  dTitle.textContent = titulo; dMeta.textContent = meta || '';
  dBody.innerHTML = html; dBody.scrollTop = 0;
  dAct.hidden = !opc.mun; el('qrMun').setAttribute('aria-expanded','false');
  dlg.classList.toggle('largo', !!opc.largo);
  if (!overlay.classList.contains('open')) ultimoFoco = document.activeElement;
  overlay.classList.add('open');
  dTitle.setAttribute('tabindex','-1'); dTitle.focus({ preventScroll:true });
}
let ultimoFoco = null;
function fecharModal(){
  overlay.classList.remove('open'); munAberto = null; ctx = null; syncUrl();
  if (ultimoFoco && document.contains(ultimoFoco)){ try{ ultimoFoco.focus({ preventScroll:true }); }catch(e){} }
  ultimoFoco = null;
}
overlay.addEventListener('keydown',e=>{
  if (e.key!=='Tab' || !overlay.classList.contains('open')) return;
  const f = [...dlg.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled && x.offsetParent!==null);
  if (!f.length) return;
  const a = f[0], z = f[f.length-1];
  if (e.shiftKey && (document.activeElement===a || document.activeElement===dTitle)){ e.preventDefault(); z.focus(); }
  else if (!e.shiftKey && document.activeElement===z){ e.preventDefault(); a.focus(); }
});
function fmtField(rot,v){ return v ? `<p><span class="label">${rot}:</span> ${esc(v)}</p>` : ''; }

function cartaoProjeto(p, opc){
  opc = opc || {};
  const v = vigStatus(p);
  const valor = p.valor ? String(p.valor).replace(/[,;\s]+$/,'') : '';
  return `<div class="proj-card">
    <h3>${opc.link ? `<button class="lk" data-act="proj" data-v="${p.id}">${esc(p.nome)}</button>` : esc(p.nome)}</h3>
    <div class="tag-row">
      ${p.estagio ? `<span class="tag st ${stClass(p.estagio)}">${esc(p.estagio)}</span>` : ''}
      ${v ? `<span class="tag vig-${v.k}">${esc(v.txt)}</span>` : ''}
      ${valor ? `<span class="tag gold">${esc(valor)}</span>` : ''}
      ${p.orgao ? `<span class="tag">${esc(p.orgao)}</span>` : ''}
      ${p.processo ? `<span class="tag">Processo ${esc(p.processo)}</span>` : ''}
    </div>
    ${(p.temas&&p.temas.length) ? `<div class="tag-row">${p.temas.map(t=>`<span class="tag tema">${esc(t)}</span>`).join('')}</div>` : ''}
    ${opc.nota && p.municipios && opc.mun && (p.nota_local) ? `<p class="nota-local"><span class="label">Neste município:</span> ${esc(p.nota_local)}</p>` : ''}
    ${p.aprox ? `<p class="nota-aprox"><span class="label">Localização aproximada:</span> ${esc(p.aprox)}</p>` : ''}
    ${fmtField('Edital',p.edital)}${fmtField('Proponente',p.proponente)}${fmtField('Instrumento',p.instrumento)}
    ${fmtField('Objeto',p.objeto)}${fmtField('Público-alvo',p.publico_alvo)}${fmtField('Resultados esperados',p.resultados)}
    ${fmtField('Beneficiários em Sergipe',p.beneficiarios_se)}${fmtField('Equipamentos adquiridos',p.equipamentos)}
    ${fmtField('Beneficiários (associações/cooperativas)',p.beneficiarios_nome)}
    ${fmtField('Valores e prazos',p.nota_valores)}${fmtField('Vigência',vigenciaTxt(p))}
    ${fmtField('Observações',p.observacoes)}
  </div>`;
}

/* ----- blocos de políticas públicas ----- */
function tabela(cols, rows){
  const head = cols.map(c=>`<th class="${c.l?'l':''}">${c.h}</th>`).join('');
  const body = rows.map(r=>`<tr>${cols.map(c=>`<td class="${c.l?'l':''}${c.w?' w':''}">${c.f(r)}</td>`).join('')}</tr>`).join('');
  return `<div class="tbl-wrap"><table class="pol-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}
function comp(nome, fn, rot){
  const vals = allNames.map(n=>fn(n)||0);
  const tot = vals.reduce((a,b)=>a+b,0), meu = fn(nome)||0;
  if (!meu || !tot) return '';
  const pos = vals.filter(v=>v>meu).length + 1, n = vals.filter(v=>v>0).length;
  return `<p class="pol-cmp">${rot}: <b>${pct(meu/tot)}</b> do total do estado · <b>${pos}º</b> entre ${n} municípios com registro</p>`;
}
const URL_SITE = 'https://sfda-se.github.io/ProjetosSE/';
const FALABR = 'https://falabr.cgu.gov.br/';
const FONTE_CURTA = { 'CAF':'MDA (DCAF)', 'Proinf':'MDA', 'Garantia-Safra':'Portal da Transparência (CGU)', 'Pronaf':'Banco Central (SICOR)', 'PAA':'MDS (VIS DATA)', 'Fomento Rural':'MDS (VIS DATA)',
  'Proagro':'Banco Central', 'PNCF':'Banco Central (SICOR)', 'Assentamentos lista':'Incra', 'Quilombolas':'Incra (Diário Oficial da União)' };
const AJUDA = {
  'CAF':'Cadastro Nacional da Agricultura Familiar. Identifica e qualifica as unidades familiares e as formas associativas da agricultura familiar para o acesso a políticas públicas. Cada CAF de pessoa física corresponde a uma unidade familiar de produção agrária (UFPA).',
  'Proinf':'Programa de Apoio a Projetos de Infraestrutura e Serviços em Territórios Rurais. Financiou obras e equipamentos de uso coletivo, escolhidos pelos colegiados territoriais.',
  'Garantia-Safra':'Benefício pago a agricultores familiares que perdem a safra por seca ou excesso de chuva em municípios que aderiram ao programa.',
  'Pronaf':'Programa Nacional de Fortalecimento da Agricultura Familiar. Oferece crédito rural com juros reduzidos. O Pronaf A atende assentados da reforma agrária e do crédito fundiário, e o Pronaf B, famílias de menor renda.',
  'PAA':'Programa de Aquisição de Alimentos. O governo compra alimentos da agricultura familiar e os destina a pessoas em insegurança alimentar, escolas e entidades socioassistenciais.',
  'Fomento Rural':'Programa de Fomento às Atividades Produtivas Rurais. Oferece recurso financeiro não reembolsável e acompanhamento técnico a famílias rurais em situação de pobreza.',
  'Proagro':'Programa de Garantia da Atividade Agropecuária. Funciona como seguro do crédito rural: cobre a dívida quando a lavoura é perdida por eventos como seca ou granizo.',
  'PNCF':'Programa Nacional de Crédito Fundiário. Financia a compra de terra por agricultores sem terra ou com pouca terra, com pagamento em longo prazo.',
  'Assentamentos lista':'Projetos de assentamento criados pelo Incra na reforma agrária. "Capacidade" é o número de famílias que a área comporta, e não o de famílias hoje assentadas.',
  'Quilombolas':'Territórios de comunidades remanescentes de quilombos, reconhecidos e declarados pelo Incra. O reconhecimento das famílias dá acesso às políticas do Programa Nacional de Reforma Agrária.'
};
const LIMITES = {
  'CAF':'A planilha não informa se cadastros inativos entram na contagem. "Membros" são as pessoas de cada família cadastrada, por isso somam mais do que as unidades familiares. A relação de associações e cooperativas traz só as que têm CAF. Empreendimentos familiares não são nomeados.',
  'Proinf':'Cobre apenas 2009 a 2020. A lista foi informada pela SFDA-SE por território. Valores nominais, sem correção pela inflação.',
  'Garantia-Safra':'Aparecem só os municípios e anos com pagamento. "Famílias" é o maior número pago em um mês do ano. Os dados de 2026 são parciais.',
  'Pronaf':'Contratos do Banco Central, somados por município. Os dados de 2026 são parciais. Valores nominais, sem correção pela inflação.',
  'PAA':'Os dados de 2026 são parciais. Valores nominais, sem correção pela inflação.',
  'Fomento Rural':'Os dados de 2026 são parciais. "Acumulado" soma as famílias dos anos anteriores.',
  'Proagro':'Os dados de 2026 são parciais. Valores nominais, sem correção pela inflação.',
  'PNCF':'A lista de comunidades vem de planilha da SFDA-SE sem data de referência e cobre mais municípios do que os contratos do Banco Central.',
  'Assentamentos lista':'A relação do Incra não informa a situação atual de cada projeto. Os criados por portaria recente vêm de atos do Diário Oficial. Só parte dos assentamentos tem perímetro no SIGEF.',
  'Quilombolas':'A relação pode estar incompleta, porque atos publicados na Seção 3 do Diário Oficial não foram consultados. A área é a do território inteiro, que pode abranger mais de um município.'
};
function bloco(titulo, resumo, corpo, chave, cmp, extra){
  const m = POL.meta[chave] || {};
  const nota = [m.periodo ? `Período: ${m.periodo}.` : '', m.obs || ''].filter(Boolean).join(' ');
  const curta = [FONTE_CURTA[chave] ? `Fonte: ${FONTE_CURTA[chave]}` : '', m.periodo ? `período: ${m.periodo}` : '', `site atualizado em ${META.atualizado||'–'}`].filter(Boolean).join(' · ');
  return `<details class="pol"><summary><span class="pol-t">${titulo}</span><span class="pol-h">${resumo}</span><span class="pol-meta">${esc(curta)}</span></summary>
    <div class="pol-b">${AJUDA[chave]?`<p class="pol-oque"><span class="label">O que é:</span> ${esc(AJUDA[chave])}</p>`:''}${corpo}${cmp||''}${LIMITES[chave]?`<p class="pol-lim"><span class="label">Limites destes dados:</span> ${esc(LIMITES[chave])}</p>`:''}<p class="pol-src"><span class="label">Fonte completa:</span> ${esc(m.fonte||'')}.${nota?' '+esc(nota):''}${extra||''}</p></div></details>`;
}
const semReg = '<span class="pol-none">Sem registros</span>';
function polCAF(n){
  const c = D(n).caf, t = 'Cadastro Nacional da Agricultura Familiar (CAF)';
  if (!c) return bloco(t,semReg,'<p class="pol-empty">Sem dados do CAF para este município.</p>','CAF');
  const p = v => !c.pf ? '–' : v===0 ? '0%' : pct(v/c.pf);
  const lin = l => tabela([{h:'',f:x=>x[0],l:1},{h:'CAFs',f:x=>num(x[1])},{h:'% do total',f:x=>p(x[1])}], l);
  const memb = c.mulheres + c.homens, jov = c.jov_m + c.jov_h;
  const ents = c.ents.length ? `<div class="pol-sub">Associações e cooperativas com CAF (${c.ents.length})</div>` + tabela([
      {h:'Tipo',f:x=>esc(x.tipo),l:1},{h:'Nome',f:x=>esc(x.nome),l:1,w:1},{h:'CNPJ',f:x=>esc(x.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5')),l:1},
      {h:'Sócios com CAF',f:x=>num(x.com)},{h:'Sem CAF',f:x=>num(x.sem)},{h:'% com CAF',f:x=>x.total?pct(x.com/x.total):'–'}], c.ents)
    + (c.emp ? `<p class="pol-tot">Há ainda ${c.emp} empreendimento${c.emp>1?'s':''} familiar${c.emp>1?'es':''} com CAF, não nomeado${c.emp>1?'s':''}.</p>` : '') : '<p class="pol-empty">Nenhuma associação ou cooperativa com CAF neste município.</p>';
  const corpo = `<div class="pol-sub">Localização do imóvel principal</div>` + lin([['Rural',c.rural],['Periurbana',c.periurbano],['Urbana',c.urbano]])
    + `<div class="pol-sub">Caracterização da família</div>` + lin([['Assentadas pelo PNRA (reforma agrária)',c.pnra],['Beneficiárias do PNCF (crédito fundiário)',c.pncf],['Quilombolas',c.quilombola],['Indígenas',c.indigena],['Outros povos e comunidades tradicionais',c.outros],['Demais agricultores familiares',c.demais]])
    + `<div class="pol-sub">Atividade principal</div>` + lin([['Agricultura, pecuária e outras atividades',c.agro],['Aquicultura',c.aqui],['Silvicultura',c.silv],['Extrativismo',c.extr],['Pesca artesanal',c.pesca]])
    + `<div class="pol-sub">Membros cadastrados, por sexo</div>` + tabela([{h:'',f:x=>x[0],l:1},{h:'Mulheres',f:x=>num(x[1])},{h:'Homens',f:x=>num(x[2])},{h:'Total',f:x=>num(x[1]+x[2])}],[['Todas as idades',c.mulheres,c.homens],['Jovens de 16 a 29 anos',c.jov_m,c.jov_h]])
    + `<p class="pol-tot">As mulheres são <b>${memb?pct(c.mulheres/memb):'–'}</b> dos membros cadastrados e os jovens, <b>${memb?pct(jov/memb):'–'}</b>.</p>` + ents;
  return bloco(t,`${num(c.pf)} CAF${c.pf!==1?'s':''} de pessoa física · ${num(c.pj)} de pessoa jurídica`,corpo,'CAF', comp(n,x=>D(x).caf?D(x).caf.pf:0,'CAFs de pessoa física'));
}
function polProinf(n){
  const r = D(n).proinf || [];
  if (!r.length) return bloco('Infraestrutura nos territórios rurais (Proinf)',semReg,'<p class="pol-empty">Nenhum convênio do Proinf registrado neste município (2009 a 2020).</p>','Proinf');
  return bloco('Infraestrutura nos territórios rurais (Proinf)',`${r.length} convênio${r.length>1?'s':''} · ${brlShort(sum(r,'v'))} de repasse`,
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Convênio',f:x=>esc(x.conv),l:1},{h:'Objeto',f:x=>esc(x.objeto),l:1,w:1},{h:'Proponente',f:x=>esc(x.prop),l:1,w:1},{h:'Repasse',f:x=>brl(x.v)},{h:'Parlamentar',f:x=>esc(x.parl||'–'),l:1,w:1}],r)
    + `<p class="pol-tot">Total repassado: <b>${brl(sum(r,'v'))}</b>. O Proinf foi uma linha de investimento do MDA nos territórios rurais, com projetos escolhidos pelos colegiados territoriais.</p>`,
    'Proinf', comp(n,x=>sum(D(x).proinf,'v'),'Repasse do Proinf'));
}
function polGS(n){
  const d = D(n), r = d.gs.filter(x=>x.valor>0||x.benef>0);
  if (!r.length) return bloco('Seguro para perda de safra (Garantia-Safra)',semReg,'<p class="pol-empty">Nenhum pagamento do Garantia-Safra neste município no período.</p>','Garantia-Safra');
  const l = r[r.length-1];
  return bloco('Seguro para perda de safra (Garantia-Safra)',`${num(l.benef)} famílias em ${l.ano} · ${brlShort(l.valor)}`,
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Meses pagos',f:x=>num(x.meses)},{h:'Famílias (máx. mês)',f:x=>num(x.benef)},{h:'Valor pago',f:x=>brl(x.valor)}],r.slice().reverse())
    + `<p class="pol-tot">Total pago no período: <b>${brl(sum(r,'valor'))}</b> em ${r.length} ano${r.length>1?'s':''} com pagamento.</p>`,
    'Garantia-Safra', comp(n,x=>pick(D(x).gs,l.ano,'benef'),`Famílias em ${l.ano}`));
}
function polPronaf(n){
  const d = D(n), r = d.pronaf.filter(x=>x.q>0||x.vf>0);
  if (!r.length) return bloco('Crédito para a agricultura familiar (Pronaf)',semReg,'<p class="pol-empty">Sem contratos de crédito rural registrados.</p>','Pronaf');
  const l = lastRow(d.pronaf,x=>x.q>0);
  return bloco('Crédito para a agricultura familiar (Pronaf)', l ? `${num(l.q)} contrato${l.q>1?'s':''} em ${l.ano} · ${brlShort(l.v)}` : 'Sem contratos Pronaf',
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Pronaf A',f:x=>num(x.qa)},{h:'Pronaf B',f:x=>num(x.qb)},{h:'Demais',f:x=>num(x.qo)},{h:'Total contratos',f:x=>num(x.q)},{h:'Valor Pronaf',f:x=>brl(x.v)},{h:'Fora do Pronaf',f:x=>brl(x.vf)}],r.slice().reverse())
    + `<p class="pol-tot">Acumulado no período: <b>${num(sum(r,'q'))}</b> contratos Pronaf, <b>${brl(sum(r,'v'))}</b> (Pronaf A: ${num(sum(r,'qa'))} · Pronaf B: ${num(sum(r,'qb'))}).</p>`,
    'Pronaf', l ? comp(n,x=>pick(D(x).pronaf,l.ano,'v'),`Valor em ${l.ano}`) : '');
}
function polPAA(n){
  const d = D(n), r = d.paa.filter(x=>x.agr>0||x.v>0);
  const t = 'Compra de alimentos da agricultura familiar (PAA)';
  if (!r.length) return bloco(t,semReg,'<p class="pol-empty">Sem aquisições do PAA registradas.</p>','PAA');
  const l = r[r.length-1];
  return bloco(t,`${num(l.agr)} agricultor${l.agr>1?'es':''} em ${l.ano} · ${brlShort(l.v)}`,
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Agricultores',f:x=>num(x.agr)},{h:'Valor',f:x=>brl(x.v)},{h:'Leite (litros)',f:x=>num(x.leite_l)},{h:'Doação simultânea (kg)',f:x=>num(x.cds_kg)}],r.slice().reverse())
    + `<p class="pol-tot">Valor acumulado no período: <b>${brl(sum(r,'v'))}</b>. Os agricultores não são somados entre anos, pois a mesma pessoa pode participar em mais de um ano.</p>`,
    'PAA', comp(n,x=>pick(D(x).paa,l.ano,'v'),`Valor pago em ${l.ano}`));
}
function polFomento(n){
  const d = D(n), r = d.fomento.filter(x=>x.novas>0||x.rec>0||x.acum>0||x.mul>0);
  if (!r.length) return bloco('Apoio a famílias rurais em situação de pobreza (Fomento Rural)',semReg,'<p class="pol-empty">Sem famílias atendidas pelo Fomento Rural.</p>','Fomento Rural');
  const ac = lastAcum(n);
  return bloco('Apoio a famílias rurais em situação de pobreza (Fomento Rural)',`${num(ac||sum(r,'novas'))} famílias atendidas no total · ${brlShort(sum(r,'rec'))}`,
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Novas no ano',f:x=>num(x.novas)},{h:'Acumulado',f:x=>num(x.acum)},{h:'Mulheres responsáveis',f:x=>num(x.mul)},{h:'Recursos',f:x=>brl(x.rec)}],r.slice().reverse())
    + `<p class="pol-tot">Recursos acumulados no período: <b>${brl(sum(r,'rec'))}</b>.</p>`,
    'Fomento Rural', comp(n,lastAcum,'Famílias atendidas'));
}
function polProagro(n){
  const d = D(n), r = d.proagro.filter(x=>x.c>0);
  if (!r.length) return bloco('Seguro do crédito rural (Proagro)',semReg,'<p class="pol-empty">Sem contratos de Proagro registrados.</p>','Proagro');
  const l = r[r.length-1];
  return bloco('Seguro do crédito rural (Proagro)',`${num(l.c)} contrato${l.c>1?'s':''} em ${l.ano} · ${brlShort(l.v)} amparados`,
    tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Contratos',f:x=>num(x.c)},{h:'Área (ha)',f:x=>dec(x.ha)},{h:'Valor amparado',f:x=>brl(x.v)},{h:'Sinistros deferidos',f:x=>num(x.s)},{h:'Valor deferido',f:x=>brl(x.vd)}],r.slice().reverse())
    + `<p class="pol-tot">Acumulado: <b>${num(sum(r,'c'))}</b> contratos, <b>${num(sum(r,'s'))}</b> sinistros deferidos, <b>${brl(sum(r,'vd'))}</b> pagos em indenizações.</p>`,
    'Proagro', comp(n,x=>pick(D(x).proagro,l.ano,'v'),`Valor amparado em ${l.ano}`));
}
function polPNCF(n){
  const d = D(n), r = d.pncf, c = d.pncf_com || [];
  const titulo = 'Crédito para comprar terra (Crédito Fundiário, PNCF)';
  if (!r.length && !c.length) return bloco(titulo,semReg,'<p class="pol-empty">Sem contratos nem comunidades do crédito fundiário registrados neste município.</p>','PNCF');
  const partes = [];
  if (r.length) partes.push(`${num(sum(r,'c'))} contrato${sum(r,'c')>1?'s':''} · ${brlShort(sum(r,'v'))}`);
  if (c.length) partes.push(`${c.length} comunidade${c.length>1?'s':''}`);
  let corpo = '';
  if (c.length) corpo += `<div class="pol-sub">Assentamentos e comunidades (${c.length})</div>` + tabela([{h:'Assentamento ou comunidade',f:x=>esc(x.nome),l:1,w:1},{h:'Cultura ou criação',f:x=>esc(x.cultura||'–'),l:1,w:1}],c)
    + `<p class="pol-src"><span class="label">Fonte da lista:</span> ${esc((POL.meta['PNCF-comunidades']||{}).fonte||'')}.</p>`;
  if (r.length) corpo += `<div class="pol-sub">Contratos do Banco Central, por linha</div>` + tabela([{h:'Ano',f:x=>x.ano,l:1},{h:'Linha',f:x=>esc(x.linha),l:1,w:1},{h:'Contratos',f:x=>num(x.c)},{h:'Valor',f:x=>brl(x.v)}],r.slice().reverse())
    + `<p class="pol-tot">Total no período: <b>${num(sum(r,'c'))}</b> contratos, <b>${brl(sum(r,'v'))}</b>.</p>`;
  const cmpTxt = c.length ? comp(n,x=>D(x).pncf_com.length,'Comunidades do PNCF') : '';
  return bloco(titulo,partes.join(' · '),corpo,'PNCF',cmpTxt);
}
function polAssent(n){
  const a = D(n).assent;
  const t = 'Assentamentos da reforma agrária (Incra)';
  if (!a.n) return bloco(t,semReg,'<p class="pol-empty">Nenhum projeto de assentamento do Incra neste município.</p>','Assentamentos');
  const mapaCel = x => assentPorCod[x.cod] ? `<button class="ass-ver" data-act="assver" data-v="${esc(x.cod)}">Ver no mapa</button>` : '<span class="pol-none">Sem perímetro</span>';
  const comPerim = a.lista.filter(x=>assentPorCod[x.cod]).length;
  const atos = a.lista.filter(x=>x.ato).map(x=>`<div class="ato"><p><span class="label">${esc(x.nome)}:</span> criado pela ${esc(x.ato)}${x.processo?' (processo '+esc(x.processo)+')':''}.</p><blockquote>${esc(x.ato_texto)}</blockquote>${x.obs?`<p>${esc(x.obs)}</p>`:''}</div>`).join('');
  return bloco(t,`${a.n} projeto${a.n>1?'s':''} · ${num(a.cap)} famílias (capacidade) · ${nf.format(Math.round(a.ha))} ha`,
    tabela([{h:'Projeto',f:x=>esc(x.nome),l:1,w:1},{h:'Tipo',f:x=>esc(x.tipo),l:1},{h:'Fase',f:x=>esc(x.fase),l:1},{h:'Criação',f:x=>esc(x.data),l:1},{h:'Famílias',f:x=>num(x.cap)},{h:'Área (ha)',f:x=>dec(x.ha)},{h:'Perímetro',f:mapaCel,l:1}],a.lista)
    + `<p class="pol-tot">Projetos criados entre <b>${a.de}</b> e <b>${a.ate}</b>. Capacidade total: <b>${num(a.cap)}</b> famílias em <b>${dec(a.ha)}</b> ha. <b>${comPerim}</b> de ${a.n} projeto${a.n>1?'s têm':' tem'} perímetro georreferenciado no SIGEF (Incra), desenhado no mapa em verde.</p>`
    + (atos ? `<div class="pol-sub">Criados por portaria recente</div>${atos}` : ''),
    'Assentamentos lista', comp(n,x=>D(x).assent.cap||0,'Capacidade de famílias'), ` Perímetros: ${esc((POL.meta['Assentamentos-SIGEF']||{}).fonte||'')}.`);
}
function polQuilombola(n){
  const q = D(n).quilombola || [];
  const t = 'Territórios quilombolas (Incra)';
  if (!q.length) return bloco(t,semReg,'<p class="pol-empty">Nenhum território quilombola reconhecido pelo Incra neste município na relação da SFDA-SE.</p>','Quilombolas');
  const curto = x => x.nome.replace('Comunidade Remanescente de Quilombo ','').replace('Comunidade Quilombola ','').replace('Território Quilombola ','');
  const corpo = q.map(x=>{
    const partes = [];
    if (x.ha) partes.push(`Território com <b>${dec(x.ha)} ha</b>` + (x.municipios.length>1 ? ` no total, localizado em ${x.municipios.length} municípios: ${esc(x.municipios.join(', '))}. A portaria não divide a área por município.` : `, no município de ${esc(x.municipios[0])}.`));
    if (x.familias) partes.push(`<b>${num(x.familias)} famílias</b> reconhecidas pelo Incra para acesso às políticas do Programa Nacional de Reforma Agrária` + (x.sipra ? ` (código SIPRA ${esc(x.sipra)})` : '') + '.');
    let h = `<div class="ato"><p><span class="label">${esc(x.nome)}</span> · ${esc(x.situacao)}.</p>` + partes.map(p=>`<p>${p}</p>`).join('');
    if (x.ato_terras) h += `<p>${esc(x.ato_terras)}.</p><blockquote>${esc(x.ato_terras_texto)}</blockquote>`;
    h += `<p>${esc(x.ato)}${x.processo ? ` (processo ${esc(x.processo)})` : ''}.</p><blockquote>${esc(x.ato_texto)}</blockquote><p>${esc(x.obs)}</p></div>`;
    return h;
  }).join('');
  const fam = q.reduce((a,x)=>a+(x.familias||0),0);
  return bloco(t,`${q.length} território${q.length>1?'s':''}${fam?` · ${num(fam)} famílias reconhecidas`:''} · ${esc(q.map(curto).join(', '))}`,corpo,'Quilombolas');
}
function politicasHtml(n){
  if (!POL.dados[n]) return '<div class="empty-state">Sem dados de políticas públicas para este município.</div>';
  const d = POL.dados[n], t = terrOf(n);
  return `<p class="pol-intro">Histórico do Proinf e séries anuais das políticas da agricultura familiar e da reforma agrária. Toque em uma política para ver os valores ano a ano.
    ${t!==FORA ? ` <span class="tag gold">Território ${esc(t)}</span>` : ' <span class="tag">Fora dos territórios da cidadania</span>'}${d.alto ? ' <span class="tag gold">Alto Sertão Sergipano</span>' : ''}</p>`
    + polCAF(n)+polProinf(n)+polGS(n)+polPronaf(n)+polPAA(n)+polFomento(n)+polProagro(n)+polPNCF(n)+polAssent(n)+polQuilombola(n);
}

/* ----- diálogo do município ----- */
function projetosMunHtml(n){
  const todos = porMun[n] || [], vis = visiveis(n);
  if (!todos.length) return '<div class="empty-state">Nenhum projeto do MDA identificado na planilha de projetos para este município. Veja a aba "Políticas públicas".</div>';
  let h = '';
  if (filtrosAtivos()) h += `<div class="aviso">Filtros ativos: mostrando ${vis.length} de ${todos.length} projeto${todos.length>1?'s':''}. <button class="lk" data-act="limpar">Limpar filtros</button></div>`;
  if (!vis.length) return h + '<div class="empty-state">Nenhum projeto deste município corresponde aos filtros ativos.</div>';
  return h + vis.map(p=>cartaoProjeto(p,{ nota:true, mun:true })).join('');
}
function resumoMun(n){
  const d = D(n), t = terrOf(n), todos = porMun[n] || [], f = [];
  f.push(t!==FORA ? `${n} faz parte do Território da Cidadania ${t}.` : `${n} não faz parte de um Território da Cidadania.`);
  if (d.caf) f.push(`O CAF registra ${num(d.caf.pf)} unidade${d.caf.pf!==1?'s':''} familiar${d.caf.pf!==1?'es':''} de produção agrária${d.caf.pj?` e ${d.caf.pj} associaç${d.caf.pj>1?'ões ou cooperativas':'ão ou cooperativa'} com CAF`:''}.`);
  f.push(todos.length ? `A SFDA-SE identificou ${todos.length} projeto${todos.length>1?'s':''} do MDA neste município.` : 'Não há projeto do MDA identificado neste município na planilha da SFDA-SE.');
  const paa = lastRow(d.paa,x=>x.agr>0); if (paa) f.push(`Em ${paa.ano}, ${num(paa.agr)} agricultor${paa.agr>1?'es':''} forneceram alimentos ao PAA, com ${brlShort(paa.v)} pagos.`);
  const gs = d.gs.filter(x=>x.benef>0); if (gs.length){ const l = gs[gs.length-1]; f.push(l.benef>1 ? `Em ${l.ano}, ${num(l.benef)} famílias receberam o Garantia-Safra.` : `Em ${l.ano}, 1 família recebeu o Garantia-Safra.`); }
  const pr = lastRow(d.pronaf,x=>x.q>0); if (pr) f.push(`Em ${pr.ano}, foram ${num(pr.q)} contrato${pr.q>1?'s':''} de Pronaf, somando ${brlShort(pr.v)}.`);
  if (d.assent.n) f.push(`O Incra registra ${d.assent.n} projeto${d.assent.n>1?'s':''} de assentamento, com capacidade para ${num(d.assent.cap)} famílias.`);
  if (d.pncf_com.length) f.push(`Há ${d.pncf_com.length} comunidade${d.pncf_com.length>1?'s':''} atendida${d.pncf_com.length>1?'s':''} pelo Crédito Fundiário.`);
  if ((d.quilombola||[]).length) f.push(`Há ${d.quilombola.length} território${d.quilombola.length>1?'s':''} ou comunidade${d.quilombola.length>1?'s':''} quilombola${d.quilombola.length>1?'s':''} com ato do Incra.`);
  return `<div class="resumo" role="note"><p class="resumo-t">Resumo</p><ul>${f.slice(0,8).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
    <p class="resumo-n">Resumo gerado a partir dos dados abaixo. Os valores são os do último ano com registro e podem ser parciais.</p></div>`;
}
function qrSvg(url){
  try { const q = qrcode(0,'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize:4, margin:2, scalable:true }); } catch(e){ return ''; }
}
const urlMun = n => URL_SITE + '?m=' + encodeURIComponent(n);
function qrBloco(n){
  return `<div class="qr-box" id="qrBox" hidden><div class="qr-img" role="img" aria-label="QR code com o endereço da ficha de ${esc(n)}">${qrSvg(urlMun(n))}</div>
    <div class="qr-txt"><b>Acesse esta ficha pelo celular</b><br>Aponte a câmera para o QR code ou digite o endereço:<br><span class="qr-url">${esc(urlMun(n))}</span></div></div>`;
}
function openDialog(n, tab){
  { const d = el('dica'); if (d) d.hidden = true; }
  munAberto = n; ctx = { tipo:'mun', n };
  const todos = porMun[n] || [];
  const t = terrOf(n);
  const meta = (todos.length ? `${todos.length} projeto${todos.length>1?'s':''} do MDA identificado${todos.length>1?'s':''} neste município` : 'Nenhum projeto do MDA identificado neste município')
    + (t!==FORA ? ` · Território da Cidadania ${t}` : '');
  if (F.politica.size){
    const FN = { 'CAF':polCAF,'Proinf':polProinf,'Garantia-Safra':polGS,'Pronaf':polPronaf,'PAA':polPAA,'Fomento Rural':polFomento,'Proagro':polProagro,'Crédito Fundiário':polPNCF,'Assentamentos':polAssent,'Quilombolas':polQuilombola };
    const sel = POLITICAS_FILTRO.filter(x=>F.politica.has(x[0]));
    const blocos = POL.dados[n] ? sel.map(x=>FN[x[0]](n)).join('') : '<div class="empty-state">Sem dados de políticas públicas para este município.</div>';
    const h = `<div class="aviso">Filtro ativo: mostrando só ${esc(sel.map(x=>x[1]).join(', '))}. <button class="lk" data-act="limpar">Limpar filtro</button></div>` + blocos;
    abrirModal(n, `Política pública filtrada` + (t!==FORA ? ` · Território da Cidadania ${t}` : ''), h, { mun:true });
    dBody.querySelectorAll('details.pol').forEach(d=>{ d.open = true; });
    syncUrl();
    return;
  }
  const html = resumoMun(n) + qrBloco(n) + `<div class="tabs" role="tablist">
      <button class="tab" data-act="tab" data-v="proj" role="tab">Projetos do MDA (${todos.length})</button>
      <button class="tab" data-act="tab" data-v="pol" role="tab">Políticas públicas</button></div>
    <div class="tab-panel" data-panel="proj" data-titulo="Projetos do MDA">${projetosMunHtml(n)}</div>
    <div class="tab-panel" data-panel="pol" data-titulo="Políticas públicas">${politicasHtml(n)}</div>`;
  abrirModal(n, meta, html, { mun:true });
  mudarAba(tab || (visiveis(n).length || todos.length ? 'proj' : 'pol'));
  syncUrl();
}
function mudarAba(t){
  dBody.querySelectorAll('.tab').forEach(b=>{ const on = b.dataset.v===t; b.classList.toggle('on',on); b.setAttribute('aria-selected',String(on)); });
  dBody.querySelectorAll('.tab-panel').forEach(p=>p.classList.toggle('on',p.dataset.panel===t));
  dBody.scrollTop = 0;
}

/* ----- programas sem município ----- */
function openSem(){
  ctx = { tipo:'sem' };
  abrirModal('Programas sem município definido',`${semMun.length} programa${semMun.length>1?'s':''} do MDA em Sergipe cujos municípios ainda não foram definidos ou consolidados`,
    semMun.map(p=>`<div class="proj-card"><h3>${esc(p.nome)}</h3><div class="tag-row">
      ${p.estagio?`<span class="tag st ${stClass(p.estagio)}">${esc(p.estagio)}</span>`:''}
      ${p.valor_se?`<span class="tag gold">${esc(p.valor_se)} em Sergipe</span>`:(p.valor_nacional?`<span class="tag gold">${esc(p.valor_nacional)} (valor nacional)</span>`:'')}
      ${p.orgao?`<span class="tag">${esc(p.orgao)}</span>`:''}${p.processo?`<span class="tag">Processo ${esc(p.processo)}</span>`:''}</div>
      ${fmtField('Edital',p.edital)}${fmtField('Proponente',p.proponente)}${fmtField('Instrumento',p.instrumento)}${fmtField('Objeto',p.objeto)}
      ${fmtField('Situação em Sergipe',p.obs)}${fmtField('Resultados',p.resultados)}</div>`).join(''));
}

/* ----- detalhe de um projeto ----- */
function openProjeto(id){
  const p = projById[id]; if (!p) return;
  ctx = { tipo:'proj', id };
  const muns = (p.municipios||[]).slice().sort(pt);
  const html = cartaoProjeto(p) + `<div class="pol-sub">Municípios (${muns.length})</div><div class="muni-chips">${muns.map(m=>`<button class="mchip com" data-act="mun" data-v="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <div class="toolrow"><button class="btn" data-act="ver" data-v="${id}">Ver no mapa</button><button class="btn sec" data-act="lista">Voltar à lista</button></div>`;
  abrirModal(p.nome, `${muns.length} município${muns.length!==1?'s':''}`, html, { largo:false });
}

/* ----- lista de projetos ----- */
let listaBusca = '', listaOrd = { k:'id', d:1 };
function linhasLista(){
  const q = norm(listaBusca);
  let l = projetos.filter(p=>(p.municipios||[]).some(m=>passa(p,m)));
  if (q) l = l.filter(p=>norm([p.nome,p.processo,p.orgao,p.estagio,(p.temas||[]).join(' '),(p.municipios||[]).join(' ')].join(' ')).includes(q));
  const k = listaOrd.k;
  const val = p => k==='id' ? parseInt(p.id.slice(1)) : k==='nome' ? norm(p.nome) : k==='estagio' ? norm(estagioDe(p)) : k==='orgao' ? norm(p.orgao||'') : k==='mun' ? (p.municipios||[]).length : k==='vig' ? (parseBR(p.vig_fim)||new Date(8e15)).getTime() : 0;
  return l.sort((a,b)=>{ const x=val(a), y=val(b); return (x<y?-1:x>y?1:0)*listaOrd.d; });
}
function tabelaLista(){
  const l = linhasLista();
  const th = (k,r,cl)=>`<th class="sortable ${cl||''}" data-act="sort" data-v="${k}">${r}${listaOrd.k===k?(listaOrd.d>0?' ▲':' ▼'):''}</th>`;
  const corpo = l.map(p=>{ const v = vigStatus(p);
    return `<tr><td class="l w"><button class="lk" data-act="proj" data-v="${p.id}">${esc(p.nome)}</button></td>
    <td class="l">${p.estagio?`<span class="tag st ${stClass(p.estagio)}">${esc(p.estagio)}</span>`:'–'}</td>
    <td class="l">${esc(p.orgao||'–')}</td><td class="l w">${v?`<span class="tag vig-${v.k}">${esc(v.txt)}</span>`:(p.vig_fim?esc(p.vig_fim):'–')}</td>
    <td>${(p.municipios||[]).length}</td><td class="l w">${esc((p.temas||[]).join(', ')||'–')}</td></tr>`; }).join('');
  return `<div class="tbl-wrap alto"><table class="pol-table"><thead><tr>${th('nome','Projeto','l')}${th('estagio','Estágio','l')}${th('orgao','Órgão','l')}${th('vig','Vigência','l')}${th('mun','Municípios')}<th class="l">Temas</th></tr></thead><tbody>${corpo||'<tr><td class="l" colspan="6">Nenhum projeto encontrado.</td></tr>'}</tbody></table></div>`;
}
function openLista(){
  ctx = { tipo:'lista' };
  const fa = filtrosAtivos();
  abrirModal('Lista de projetos', `${projetos.length} projetos do MDA mapeados${fa?' · os filtros do mapa estão aplicados':''}`,
    `${fa?`<div class="aviso">Filtros ativos no mapa. <button class="lk" data-act="limpar">Limpar filtros</button></div>`:''}
     <div class="toolrow"><input id="listaBusca" type="search" placeholder="Buscar por nome, processo, município, tema..." value="${esc(listaBusca)}"></div><div id="listaTab">${tabelaLista()}</div>
     <p class="pol-src">Clique em um projeto para ver os detalhes. ${semMun.length} programa${semMun.length>1?'s':''} ainda sem município definido estão em <button class="lk" data-act="sem">Programas sem município</button>.</p>`, { largo:true });
  const inp = el('listaBusca');
  inp.addEventListener('input',e=>{ listaBusca = e.target.value; el('listaTab').innerHTML = tabelaLista(); });
}

/* ----- territórios ----- */
function agregar(nomes){
  const ids = new Set(); nomes.forEach(n=>(porMun[n]||[]).forEach(p=>ids.add(p.id)));
  const S = (fn)=>nomes.reduce((a,n)=>a+(fn(n)||0),0);
  return { mun:nomes.length, comProj:nomes.filter(n=>porMun[n]).length, proj:ids.size,
    proinfN:S(n=>D(n).proinf.length), proinfV:S(n=>sum(D(n).proinf,'v')),
    paaA:S(n=>pick(D(n).paa,REF,'agr')), paaV:S(n=>pick(D(n).paa,REF,'v')),
    gsF:S(n=>pick(D(n).gs,REF,'benef')), gsV:S(n=>pick(D(n).gs,REF,'valor')),
    prQ:S(n=>pick(D(n).pronaf,REF,'q')), prV:S(n=>pick(D(n).pronaf,REF,'v')),
    foA:S(lastAcum), cafF:S(n=>D(n).caf&&D(n).caf.pf), cafJ:S(n=>D(n).caf&&D(n).caf.pj), asN:S(n=>D(n).assent.n), asC:S(n=>D(n).assent.cap), asH:S(n=>D(n).assent.ha), pn:S(n=>D(n).pncf_com.length) };
}
const gruposTerr = () => { const g = {}; [...TERRS,FORA].forEach(t=>g[t]=allNames.filter(n=>terrOf(n)===t)); return g; };
function openTerritorios(){
  ctx = { tipo:'terr' };
  const g = gruposTerr(), cols = [...TERRS,FORA], ag = {}; cols.forEach(t=>ag[t]=agregar(g[t])); const est = agregar(allNames);
  const linhas = [
    ['Municípios',a=>num(a.mun)],['Municípios com projeto MDA',a=>num(a.comProj)],['Projetos do MDA (distintos)',a=>num(a.proj)],
    ['CAFs de pessoa física',a=>num(a.cafF)],['CAFs de pessoa jurídica',a=>num(a.cafJ)],
    ['Proinf: convênios (2009 a 2020)',a=>num(a.proinfN)],['Proinf: repasse',a=>brlShort(a.proinfV)],
    [`PAA: agricultores em ${REF}`,a=>num(a.paaA)],[`PAA: valor pago em ${REF}`,a=>brlShort(a.paaV)],
    ['Fomento Rural: famílias (acumulado)',a=>num(a.foA)],[`Garantia-Safra: famílias em ${REF}`,a=>num(a.gsF)],[`Garantia-Safra: valor em ${REF}`,a=>brlShort(a.gsV)],
    [`Pronaf: contratos em ${REF}`,a=>num(a.prQ)],[`Pronaf: valor em ${REF}`,a=>brlShort(a.prV)],
    ['Assentamentos Incra: projetos',a=>num(a.asN)],['Assentamentos Incra: famílias',a=>num(a.asC)],['Comunidades do PNCF',a=>num(a.pn)]];
  const head = `<th class="l">Indicador</th>` + cols.map(t=>`<th>${t===FORA?'Fora dos territórios':`<button class="lk" data-act="terr" data-v="${esc(t)}">${esc(t)}</button>`}</th>`).join('') + '<th>Sergipe</th>';
  const body = linhas.map(([r,f])=>`<tr><td class="l w">${r}</td>${cols.map(t=>`<td>${f(ag[t])}</td>`).join('')}<td><b>${f(est)}</b></td></tr>`).join('');
  abrirModal('Territórios da Cidadania',`Comparação entre os quatro territórios e os municípios fora deles`,
    `<p class="pol-intro">Clique no nome de um território para ver os municípios e os projetos. Os indicadores anuais usam ${REF}, o último ano completo.</p>
     <div class="tbl-wrap alto"><table class="pol-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
     <p class="pol-src">Classificação dos municípios nos territórios conforme a planilha da SFDA-SE. ${allNames.filter(n=>!(POL.dados[n]||{}).territorio).length ? 'Municípios sem território informado na planilha: ' + allNames.filter(n=>!(POL.dados[n]||{}).territorio).join(', ') + '.' : ''}</p>`, { largo:true });
}
function openTerritorio(t){
  ctx = { tipo:'terr1', t };
  const nomes = gruposTerr()[t] || []; const a = agregar(nomes);
  const ps = projetos.filter(p=>(p.municipios||[]).some(m=>nomes.includes(m)));
  const html = `<div class="toolrow"><button class="btn" data-act="terrmapa" data-v="${esc(t)}">Ver no mapa</button><button class="btn sec" data-act="territorios">Comparar territórios</button></div>
    <div class="pol-sub">Municípios (${nomes.length})</div>
    <div class="muni-chips">${nomes.map(n=>`<button class="mchip ${porMun[n]?'com':''}" data-act="mun" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <p class="pol-tot">Municípios com projeto do MDA: ${a.comProj} de ${a.mun}. Proinf: <b>${a.proinfN}</b> convênios, ${brlShort(a.proinfV)}. PAA em ${REF}: <b>${num(a.paaA)}</b> agricultores. Assentamentos do Incra: <b>${a.asN}</b> projetos, ${num(a.asC)} famílias.</p>
    <div class="pol-sub">Projetos que atuam no território (${ps.length})</div>
    ${ps.map(p=>`<p><button class="lk" data-act="proj" data-v="${p.id}">${esc(p.nome)}</button> <span class="tag st ${stClass(estagioDe(p))}">${esc(estagioDe(p))}</span> · ${(p.municipios||[]).filter(m=>nomes.includes(m)).length} município${(p.municipios||[]).filter(m=>nomes.includes(m)).length!==1?'s':''} aqui</p>`).join('') || '<p class="pol-empty">Nenhum projeto.</p>'}`;
  abrirModal(t === FORA ? FORA : `Território ${t}`, `${nomes.length} municípios`, html, { largo:false });
}

/* ----- fontes e notas ----- */
const GLOSSARIO = [
  ['ATER','Assistência Técnica e Extensão Rural. Orientação técnica prestada a agricultores familiares.'],
  ['CAF','Cadastro Nacional da Agricultura Familiar. Documento que identifica a unidade familiar e dá acesso a políticas públicas.'],
  ['DOU','Diário Oficial da União, onde são publicados os atos do governo federal.'],
  ['Fomento Rural','Programa de Fomento às Atividades Produtivas Rurais: recurso não reembolsável e acompanhamento técnico a famílias rurais em situação de pobreza.'],
  ['Garantia-Safra','Benefício pago a agricultores familiares que perdem a safra por seca ou excesso de chuva em municípios que aderiram ao programa.'],
  ['Incra','Instituto Nacional de Colonização e Reforma Agrária.'],
  ['MDA','Ministério do Desenvolvimento Agrário e Agricultura Familiar.'],
  ['PA','Projeto de Assentamento, criado pelo Incra na reforma agrária.'],
  ['PAA','Programa de Aquisição de Alimentos: o governo compra alimentos da agricultura familiar para doação e para a alimentação escolar.'],
  ['PAE','Projeto de Assentamento Agroextrativista.'],
  ['PAEp','Projeto de Assentamento Agroextrativista Pesqueiro, voltado a comunidades de pescadores.'],
  ['PDS','Projeto de Desenvolvimento Sustentável, modalidade de assentamento de base ambiental.'],
  ['PE','Projeto de assentamento criado pelo governo estadual e reconhecido pelo Incra.'],
  ['PNCF','Programa Nacional de Crédito Fundiário: financia a compra de terra por agricultores sem terra ou com pouca terra.'],
  ['PNRA','Programa Nacional de Reforma Agrária.'],
  ['Pronaf','Programa Nacional de Fortalecimento da Agricultura Familiar: crédito rural com juros reduzidos.'],
  ['Proagro','Programa de Garantia da Atividade Agropecuária: seguro do crédito rural.'],
  ['Proinf','Programa de Apoio a Projetos de Infraestrutura e Serviços em Territórios Rurais.'],
  ['SEI','Sistema Eletrônico de Informações, usado pelo governo federal para tramitar processos.'],
  ['SFDA-SE','Superintendência Federal de Desenvolvimento Agrário em Sergipe, do MDA.'],
  ['SIGEF','Sistema de Gestão Fundiária do Incra, que reúne os perímetros georreferenciados de imóveis rurais.'],
  ['SIPRA','Sistema de Informações de Projetos de Reforma Agrária. Seus códigos identificam cada assentamento.'],
  ['Território da Cidadania','Conjunto de municípios com características semelhantes e articulados em um colegiado, usado para organizar políticas rurais. Sergipe tem quatro.'],
  ['Transparência ativa','Divulgação de informações públicas por iniciativa do próprio órgão, sem que alguém precise pedir.'],
  ['UFPA','Unidade Familiar de Produção Agrária: o conjunto da família cadastrada no CAF de pessoa física.']
];
/* listas completas de assentamentos e comunidades, por programa */
function openListaPol(k){
  ctx = { tipo:'listapol', k };
  const mb = n => `<button class="lk" data-act="mun" data-v="${esc(n)}">${esc(n)}</button>`;
  if (k==='pnra' || k==='paep'){
    const so = k==='paep';
    const rows = allNames.flatMap(n=>(D(n).assent.lista||[]).filter(x=>!so||x.tipo==='PAEp').map(x=>Object.assign({mun:n},x))).sort((a,b)=>pt(a.mun,b.mun)||pt(a.nome,b.nome));
    const cap = rows.reduce((t,x)=>t+(x.cap||0),0), ha = rows.reduce((t,x)=>t+(x.ha||0),0), mm = new Set(rows.map(x=>x.mun)).size;
    const m = POL.meta['Assentamentos lista']||{};
    abrirModal(so?'Territórios pesqueiros (PAEP)':'Assentamentos do PNRA (Incra)',`${num(rows.length)} projetos de assentamento em ${mm} municípios`,
      `<p class="pol-intro">${so?'Projetos de Assentamento Agroextrativista Pesqueiro (PAEP), voltados a comunidades de pescadores, criados pelo Incra em Sergipe. Eles também fazem parte da lista geral do PNRA.':'Projetos de assentamento da reforma agrária (Programa Nacional de Reforma Agrária) registrados pelo Incra em Sergipe.'} Toque no nome do município para abrir a ficha.</p>`
      + tabela([{h:'Município',f:x=>mb(x.mun),l:1,w:1},{h:'Projeto',f:x=>esc(x.nome),l:1,w:1},{h:'Tipo',f:x=>esc(x.tipo),l:1},{h:'Fase',f:x=>esc(x.fase),l:1},{h:'Criação',f:x=>esc(x.data),l:1},{h:'Famílias',f:x=>num(x.cap)},{h:'Área (ha)',f:x=>dec(x.ha)}],rows)
      + `<p class="pol-tot">Capacidade total: <b>${num(cap)}</b> famílias em <b>${dec(ha)}</b> ha.</p>`
      + `<p class="pol-src"><span class="label">Fonte:</span> ${esc(m.fonte||'Incra')}.${m.periodo?` Período: ${esc(m.periodo)}.`:''} Capacidade é o número de famílias que o projeto comporta, não de famílias hoje assentadas.</p>`,{ largo:true });
  } else if (k==='pncf'){
    const rows = allNames.flatMap(n=>(D(n).pncf_com||[]).map(x=>Object.assign({mun:n},x))).sort((a,b)=>pt(a.mun,b.mun)||pt(a.nome,b.nome));
    const mm = new Set(rows.map(x=>x.mun)).size, m = POL.meta['PNCF-comunidades']||{};
    abrirModal('Assentamentos e comunidades do Crédito Fundiário (PNCF)',`${num(rows.length)} assentamentos e comunidades em ${mm} municípios`,
      `<p class="pol-intro">Assentamentos e comunidades atendidos pelo Programa Nacional de Crédito Fundiário (PNCF) em Sergipe. Toque no nome do município para abrir a ficha.</p>`
      + tabela([{h:'Município',f:x=>mb(x.mun),l:1,w:1},{h:'Assentamento ou comunidade',f:x=>esc(x.nome),l:1,w:1},{h:'Cultura ou criação',f:x=>esc(x.cultura||'–'),l:1,w:1}],rows)
      + `<p class="pol-src"><span class="label">Fonte:</span> ${esc(m.fonte||'MDA')}.${m.periodo?` Período: ${esc(m.periodo)}.`:''}</p>`,{ largo:true });
  }
}
function openGlossario(){
  ctx = { tipo:'glossario' };
  abrirModal('Glossário','Siglas e termos usados neste site',`<dl class="gloss">${GLOSSARIO.map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`);
}
function openSobre(){
  ctx = { tipo:'sobre' };
  const m = POL.meta;
  const li = k => m[k] ? `<li><b>${esc(k==='Assentamentos lista'?'Assentamentos (relação do Incra)':k==='PNCF-comunidades'?'PNCF, comunidades':k==='Assentamentos-SIGEF'?'Perímetros dos assentamentos':k==='Assentamentos-portarias'?'Assentamentos criados por portaria':k==='Quilombolas'?'Territórios quilombolas':k)}:</b> ${esc(m[k].fonte)}. Período: ${esc(m[k].periodo)}.</li>` : '';
  abrirModal('Fontes e notas',`Dados atualizados em ${META.atualizado||'–'}`,
    `<div class="srcbox">
      <h3>Sobre este site</h3>
      <p>Este site é um instrumento de transparência ativa da SFDA-SE: reúne, em um só lugar, informações públicas sobre os projetos e as políticas do MDA nos municípios de Sergipe. Ele é apenas informativo. Não recebe pedidos, não faz inscrição em programas e não presta atendimento.</p>
      <p>Para pedir informações ou fazer manifestações ao governo federal, use o <a href="${FALABR}" target="_blank" rel="noopener">Fala.BR</a>, plataforma oficial de acesso à informação. As siglas estão explicadas no <button class="lk" data-act="glossario">Glossário</button>.</p>
      <h3>Projetos do MDA</h3>
      <p>Levantamento da SFDA-SE a partir dos processos do SEI, consolidado na planilha "Programas do MDA em Sergipe" (atualização de dezembro de 2026). Cada projeto mostra estágio, órgão responsável, vigência e valores conforme essa planilha. A vigência é recalculada a cada acesso: "vencida" e "vence em até 90 dias" dependem da data de hoje.</p>
      <h3>Políticas públicas e Proinf</h3><ul>${['CAF','Proinf','Garantia-Safra','Pronaf','PAA','Fomento Rural','Proagro','PNCF','PNCF-comunidades','Assentamentos lista','Assentamentos-portarias','Assentamentos-SIGEF','Quilombolas'].map(li).join('')}</ul>
      <h3>Cuidados na leitura</h3><ul>
        <li>Os dados de 2026 são parciais. O período de cada política está indicado na sua ficha.</li>
        <li>Os valores são nominais, sem correção pela inflação.</li>
        <li>Projetos por lote ou território, ainda em seleção, têm a localização aproximada: os municípios efetivamente atendidos só serão conhecidos após a seleção. Esses casos aparecem com marcador tracejado e a observação "Localização aproximada".</li>
        <li>Garantia-Safra: somente os municípios com pagamento aparecem. Beneficiários são o maior número de famílias pagas em um mês do ano.</li>
        <li>A lista de comunidades do PNCF vem de planilha da SFDA-SE sem data de referência, e cobre mais municípios do que a série de contratos do Banco Central.</li>
        <li>Os perímetros do SIGEF cobrem só parte dos assentamentos da relação do Incra (os certificados ou em certificação). Cinco perímetros caem em município diferente do registrado na relação do Incra, em geral porque o projeto atravessa o limite municipal.</li>
        <li>CAF: as contagens são do Relatório Mensal do CAF e valem para a data de extração informada na ficha de cada município.</li>
        <li>Os municípios sem território informado na planilha aparecem como "fora dos territórios da cidadania".</li></ul>
      <p>Malha municipal: IBGE, Municípios de Sergipe 2025. Mapa feito com Leaflet.</p></div>`, { largo:false });
}

/* ---------- painéis flutuantes (filtros, acessibilidade) ---------- */
const panel = el('panel');
let painelAberto = null;
function opcoes(){
  const est = [...new Set(projetos.map(estagioDe))].sort(pt);
  const org = [...new Set(projetos.map(p=>p.orgao||'Não identificado'))].sort(pt);
  const tem = [...new Set(projetos.flatMap(p=>p.temas||[]))].sort(pt);
  const anos = [...new Set(projetos.map(anoDe))].sort((a,b)=>a===SEM_ANO?1:b===SEM_ANO?-1:b-a);
  return { est, org, tem, anos };
}
function grupo(titulo, chave, lista){
  return `<h4>${titulo}</h4>` + lista.map(([v,r])=>`<label><input type="checkbox" data-g="${chave}" data-v="${esc(v)}" ${F[chave].has(v)?'checked':''}> <span>${esc(r)}</span></label>`).join('');
}
function painelFiltros(){
  const o = opcoes();
  return grupo('Ano do projeto (processo ou instrumento)','ano',o.anos.map(v=>[v,v])) + grupo('Política pública (municípios com registro)','politica',POLITICAS_FILTRO.map(([k,r,f])=>[k,`${r} (${allNames.filter(n=>f(D(n))).length})`]))
   
    + `<div class="row-btns"><button class="btn sec" data-act="limpar">Limpar filtros</button><button class="btn" data-act="fechapainel">Fechar</button></div>`;
}
function painelAcess(){
  const r = (g,v,t)=>`<label><input type="radio" name="ac-${g}" data-ac="${g}" data-v="${v}" ${ACESS[g]===v?'checked':''}> <span>${t}</span></label>`;
  return `<h4>Tamanho da letra</h4>${r('letra','normal','Normal')}${r('letra','grande','Grande')}${r('letra','maior','Muito grande')}
    <h4>Contraste</h4>${r('contraste','normal','Normal')}${r('contraste','alto','Alto contraste')}
    <p class="hint">O tamanho da letra vale para as fichas, a busca, as listas e a legenda. O mapa pode ser ampliado com os botões + e − ou com o gesto de pinça. Para navegar só pelo teclado, use a busca de município.</p>
    <div class="row-btns"><button class="btn" data-act="fechapainel">Fechar</button></div>`;
}
function abrirPainel(nome){
  if (painelAberto===nome){ fecharPainel(); return; }
  painelAberto = nome;
  panel.innerHTML = nome==='filtros' ? painelFiltros() : painelAcess();
  panel.hidden = false;
  document.querySelectorAll('.tb[data-panel]').forEach(b=>b.classList.toggle('on',b.dataset.panel===nome));
}
function fecharPainel(){
  painelAberto = null; panel.hidden = true;
  document.querySelectorAll('.tb[data-panel]').forEach(b=>b.classList.remove('on'));
}


/* ---------- eventos ---------- */
function toast(t){ const e = el('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(()=>{ e.hidden = true; },2200); }
function limparFiltros(){ Object.values(F).forEach(s=>s.clear()); refresh(); if (painelAberto==='filtros') panel.innerHTML = painelFiltros(); reabrir(); }
function reabrir(){
  if (!overlay.classList.contains('open') || !ctx) return;
  if (ctx.tipo==='mun'){ const aba = (dBody.querySelector('.tab.on')||{dataset:{}}).dataset.v; openDialog(ctx.n, aba); }
  else if (ctx.tipo==='lista') openLista();
}
function acao(a, v, alvo){
  switch(a){
    case 'tab': mudarAba(v); break;
    case 'mun': openDialog(v); { const c = centroids[v]; if (c) map.panTo(c); } break;
    case 'proj': openProjeto(v); break;
    case 'ver': { const p = projById[v]; fecharModal(); setDestaque(p.nome, p.municipios, p.id); } break;
    case 'terr': openTerritorio(v); break;
    case 'terrmapa': { const n = gruposTerr()[v]; fecharModal(); setDestaque(v===FORA?FORA:'Território '+v, n); } break;
    case 'territorios': openTerritorios(); break;
    case 'lista': openLista(); break;
    case 'sem': openSem(); break;
    case 'glossario': openGlossario(); break;
    case 'listapol': openListaPol(v); break;
    case 'sobre': openSobre(); break;
    case 'limpar': limparFiltros(); break;
    case 'semdestaque': limparDestaque(); break;
    case 'fechapainel': fecharPainel(); break;
    case 'assver': mostrarAssentamento(v); break;
    case 'sort': listaOrd = { k:v, d:(listaOrd.k===v ? -listaOrd.d : 1) }; el('listaTab').innerHTML = tabelaLista(); break;
  }
}
document.addEventListener('click', e=>{
  if (e.target.closest('a[download]')) return;
  const t = e.target.closest('[data-act]');
  if (t && !t.closest('.toolbar')) { acao(t.dataset.act, t.dataset.v, t); return; }
  const tb = e.target.closest('.tb');
  if (tb){ if (tb.dataset.panel) abrirPainel(tb.dataset.panel); else { fecharPainel(); acao(tb.dataset.act); } return; }
  if (t && t.closest('.toolbar')) { acao(t.dataset.act); return; }
  if (painelAberto && !e.target.closest('#panel')) fecharPainel();
});
panel.addEventListener('change', e=>{
  const t = e.target;
  if (t.dataset.ac){ ACESS[t.dataset.ac] = t.dataset.v; aplicarAcess(); if (t.dataset.ac==='contraste') geoLayer.setStyle(styleFeature); }
  else if (t.dataset.g){ const s = F[t.dataset.g]; t.checked ? s.add(t.dataset.v) : s.delete(t.dataset.v); refresh(); reabrir(); }
});
el('legend').addEventListener('change',e=>{ if (e.target.id==='toggleAssent') ligarAssent(e.target.checked); if (e.target.id==='togglePins'){ mostrarPins = e.target.checked; refresh(); } });
el('closeDialog').addEventListener('click', fecharModal);
el('qrMun').addEventListener('click', ()=>{ const b = el('qrBox'); if (!b) return; b.hidden = !b.hidden; el('qrMun').setAttribute('aria-expanded', String(!b.hidden)); if (!b.hidden) b.scrollIntoView({ block:'nearest', behavior: reduzMov?'auto':'smooth' }); });
overlay.addEventListener('click', e=>{ if (e.target===overlay) fecharModal(); });
document.addEventListener('keydown', e=>{ if (e.key==='Escape'){ if (overlay.classList.contains('open')) fecharModal(); else fecharPainel(); } });
el('copyLink').addEventListener('click', ()=>{
  const u = location.href;
  (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(()=>toast('Link copiado'),()=>{ window.prompt('Copie o link:',u); });
});
el('printBtn').addEventListener('click', ()=>{
  const abertos = [...dBody.querySelectorAll('details.pol')].map(d=>d.open);
  dBody.querySelectorAll('details.pol').forEach(d=>d.open = true);
  window.print();
  dBody.querySelectorAll('details.pol').forEach((d,i)=>d.open = abertos[i]);
});

/* ---------- busca ---------- */
const sIn = el('searchInput'), sRes = el('searchResults');
function buscar(f, todos){
  const q = norm((f||'').trim());
  if (!q && !todos){ sRes.classList.remove('open'); sRes.innerHTML = ''; return; }
  const m = allNames.filter(n=>norm(n).includes(q));
  sRes.innerHTML = m.length ? m.map(n=>{ const ps = porMun[n];
    return `<div class="muni-item" tabindex="0" data-name="${esc(n)}"><div class="name">${esc(n)}${ps?`<span class="badge">${ps.length}</span>`:''}</div>
      <div class="count">${ps ? esc(ps[0].nome) + (ps.length>1?' e outros':'') : 'Sem projeto do MDA na planilha · ver políticas públicas'}</div></div>`; }).join('')
    : '<div class="empty-state">Nenhum município encontrado.</div>';
  sRes.classList.add('open');
  sRes.querySelectorAll('.muni-item').forEach(it=>{
    const ir = ()=>{ const n = it.dataset.name; openDialog(n); const c = centroids[n] || centroDe(n); if (c) map.flyTo(c,10.5,{duration:reduzMov?0:.6}); sIn.value = ''; sRes.classList.remove('open'); sRes.innerHTML = ''; el('aside').classList.remove('open'); };
    it.addEventListener('click',ir); it.addEventListener('keydown',e=>{ if (e.key==='Enter') ir(); });
  });
}
function centroDe(n){ const l = layerPorNome[n]; if (!l) return null; const c = l.getBounds().getCenter(); return [c.lat,c.lng]; }
sIn.addEventListener('input',e=>buscar(e.target.value));
sIn.addEventListener('keydown',e=>{ if (e.key==='Enter'){ const it = sRes.querySelector('.muni-item'); if (it) it.click(); } });
document.addEventListener('click',e=>{ if (!e.target.closest('.search-box')) sRes.classList.remove('open'); });
document.addEventListener('click',e=>{ const a = el('aside'); if (a.classList.contains('open') && !e.target.closest('#aside') && !e.target.closest('#toggleAside')) a.classList.remove('open'); });
el('dicaFechar').addEventListener('click',()=>{ el('dica').hidden = true; });
sIn.addEventListener('focus',()=>{ if (!sIn.value.trim()) buscar('',true); });
el('toggleAside').addEventListener('click',()=>{ const a = el('aside'); a.classList.toggle('open'); if (a.classList.contains('open')) setTimeout(()=>{ sIn.focus(); buscar(sIn.value,true); },220); });

/* ---------- início ---------- */
const celular = () => window.innerWidth <= 760;
map.fitBounds(geoLayer.getBounds(),{ paddingTopLeft:[celular()?12:150, 70], paddingBottomRight:[16, celular()?56:20] });
if (celular()) el('legend').classList.add('min');
el('legend').addEventListener('click',e=>{ if (e.target.closest('.legend-title')) el('legend').classList.toggle('min'); });
el('dataAtual').textContent = META.atualizado || '–';
(function iniciar(){
  aplicarAcess();
  const q = new URLSearchParams(location.search);
  refresh();
  const p = q.get('p');
  if (p && projById[p]) setDestaque(projById[p].nome, projById[p].municipios, p);
  const m = q.get('m');
  if (m && allNames.includes(m)) openDialog(m);
})();
})();
