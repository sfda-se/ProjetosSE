(function(){
  const geojson = window.MUNICIPIOS_GEOJSON;
  const mapData = window.MAP_DATA;
  const municipiosComProjeto = mapData.municipios; // { nome: [ {...} ] }
  const centroids = mapData.centroids; // { nome: [lat, lon] }
  const programasSemMunicipio = mapData.programas_sem_municipio;

  const POL = window.POLITICAS || { meta:{}, dados:{} };
  const munNames = Object.keys(municipiosComProjeto).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const allNames = geojson.features.map(f=>f.properties.NM_MUN).sort((a,b)=>a.localeCompare(b,'pt-BR'));

  document.getElementById('statMunis').textContent = munNames.length;
  document.getElementById('statProjs').textContent = new Set(
    Object.values(municipiosComProjeto).flat().map(p=>p.id)
  ).size;

  // ---------- MAP ----------
  const map = L.map('map', { zoomControl: false, minZoom: 7 }).setView([-10.55, -37.4], 8.4);
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  let geoLayer;

  function styleFeature(feature){
    const name = feature.properties.NM_MUN;
    const hasProj = !!municipiosComProjeto[name];
    return {
      fillColor: hasProj ? '#D9A441' : '#DCE3D5',
      fillOpacity: hasProj ? 0.78 : 0.55,
      color: hasProj ? '#B5822B' : '#B9C6AE',
      weight: hasProj ? 1.6 : 1,
    };
  }

  function highlightFeature(e){
    const layer = e.target;
    layer.setStyle({ weight: 2.6, color: '#1F3A2E' });
    layer.bringToFront();
  }
  function resetHighlight(e){
    geoLayer.resetStyle(e.target);
  }

  function onEachFeature(feature, layer){
    const name = feature.properties.NM_MUN;
    const hasProj = !!municipiosComProjeto[name];
    layer.on({
      mouseover: highlightFeature,
      mouseout: resetHighlight,
      click: () => openDialog(name)
    });
    layer.bindTooltip(name + (hasProj ? ` (${municipiosComProjeto[name].length} projeto${municipiosComProjeto[name].length>1?'s':''})` : ''), {
      sticky: true, direction: 'top', className: 'muni-tooltip'
    });
  }

  geoLayer = L.geoJSON(geojson, { style: styleFeature, onEachFeature }).addTo(map);

  // markers on municipalities with projects
  const markerLayer = L.layerGroup().addTo(map);
  munNames.forEach(name => {
    const c = centroids[name];
    if (!c) return;
    const n = municipiosComProjeto[name].length;
    const icon = L.divIcon({
      className: 'proj-marker',
      html: `<div style="
        background:#1F3A2E;color:#F4F5EF;border:2px solid #D9A441;border-radius:50%;
        width:${n>1?30:24}px;height:${n>1?30:24}px;display:flex;align-items:center;justify-content:center;
        font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,0.35);
      ">${n}</div>`,
      iconSize: [n>1?30:24, n>1?30:24],
      iconAnchor: [n>1?15:12, n>1?15:12],
    });
    const m = L.marker([c[0], c[1]], { icon }).addTo(markerLayer);
    m.on('click', () => openDialog(name));
    m.bindTooltip(name, { direction: 'top', offset: [0,-14] });
  });


  // ---------- POLÍTICAS PÚBLICAS ----------
  const nf = new Intl.NumberFormat('pt-BR');
  const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const brl = v => v==null ? '–' : 'R$ ' + new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  const brlShort = v => {
    if (v==null) return '–';
    if (Math.abs(v) >= 1e6) return 'R$ ' + nf1.format(v/1e6) + ' mi';
    if (Math.abs(v) >= 1e3) return 'R$ ' + nf1.format(v/1e3) + ' mil';
    return 'R$ ' + nf.format(Math.round(v));
  };
  const num = v => v==null ? '–' : nf.format(v);
  const dec = v => v==null ? '–' : nf1.format(v);
  const sum = (arr, k) => arr.reduce((a,r)=>a + (r[k]||0), 0);
  const esc = t => String(t==null?'':t).replace(/[&<>]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));

  function table(cols, rows){
    const head = cols.map(c=>`<th${c.l?' class="l"':''}>${c.h}</th>`).join('');
    const body = rows.map(r=>`<tr>${cols.map(c=>`<td class="${c.l?'l':''}${c.w?' w':''}">${c.f(r)}</td>`).join('')}</tr>`).join('');
    return `<div class="tbl-wrap"><table class="pol-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function polBlock(titulo, headline, bodyHtml, key, extra){
    const m = POL.meta[key] || {};
    const nota = [m.periodo ? `Período: ${esc(m.periodo)}.` : '', m.obs ? esc(m.obs) : ''].filter(Boolean).join(' ');
    return `<details class="pol">
      <summary><span class="pol-t">${titulo}</span><span class="pol-h">${headline}</span></summary>
      <div class="pol-b">${bodyHtml}
        <p class="pol-src"><span class="label">Fonte:</span> ${esc(m.fonte||'')}.${nota ? ' ' + nota : ''}</p>
      </div></details>`;
  }
  const semReg = '<span class="pol-none">Sem registros</span>';

  function polGS(d){
    const r = d.gs.filter(x=>x.valor>0 || x.benef>0);
    if (!r.length) return polBlock('Garantia-Safra', semReg, '<p class="pol-empty">Nenhum pagamento do Garantia-Safra neste município no período.</p>', 'Garantia-Safra');
    const last = r[r.length-1];
    return polBlock('Garantia-Safra', `${num(last.benef)} famílias em ${last.ano} · ${brlShort(last.valor)}`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Meses pagos',f:x=>num(x.meses)},{h:'Famílias (máx. mês)',f:x=>num(x.benef)},{h:'Valor pago',f:x=>brl(x.valor)}], r.slice().reverse())
      + `<p class="pol-tot">Total pago no período: <b>${brl(sum(r,'valor'))}</b> em ${r.length} ano${r.length>1?'s':''} com pagamento.</p>`, 'Garantia-Safra');
  }
  function polPronaf(d){
    const r = d.pronaf.filter(x=>x.q>0 || x.vf>0);
    if (!r.length) return polBlock('Pronaf', semReg, '<p class="pol-empty">Sem contratos de crédito rural registrados.</p>', 'Pronaf');
    const lastP = d.pronaf.filter(x=>x.q>0).slice(-1)[0];
    const head = lastP ? `${num(lastP.q)} contrato${lastP.q>1?'s':''} em ${lastP.ano} · ${brlShort(lastP.v)}` : 'Sem contratos Pronaf';
    return polBlock('Pronaf', head,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Pronaf A',f:x=>num(x.qa)},{h:'Pronaf B',f:x=>num(x.qb)},{h:'Demais',f:x=>num(x.qo)},{h:'Total contratos',f:x=>num(x.q)},{h:'Valor Pronaf',f:x=>brl(x.v)},{h:'Fora do Pronaf',f:x=>brl(x.vf)}], r.slice().reverse())
      + `<p class="pol-tot">Acumulado no período: <b>${num(sum(r,'q'))}</b> contratos Pronaf, <b>${brl(sum(r,'v'))}</b> (Pronaf A: ${num(sum(r,'qa'))} · Pronaf B: ${num(sum(r,'qb'))}).</p>`, 'Pronaf');
  }
  function polPAA(d){
    const r = d.paa.filter(x=>x.agr>0 || x.v>0);
    if (!r.length) return polBlock('PAA - Programa de Aquisição de Alimentos', semReg, '<p class="pol-empty">Sem aquisições do PAA registradas.</p>', 'PAA');
    const last = r[r.length-1];
    return polBlock('PAA - Programa de Aquisição de Alimentos', `${num(last.agr)} agricultor${last.agr>1?'es':''} em ${last.ano} · ${brlShort(last.v)}`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Agricultores',f:x=>num(x.agr)},{h:'Valor',f:x=>brl(x.v)},{h:'Leite (litros)',f:x=>num(x.leite_l)},{h:'Doação simultânea (kg)',f:x=>num(x.cds_kg)}], r.slice().reverse())
      + `<p class="pol-tot">Valor acumulado no período: <b>${brl(sum(r,'v'))}</b>. Os agricultores não são somados entre anos, pois a mesma pessoa pode participar em mais de um ano.</p>`, 'PAA');
  }
  function polFomento(d){
    const r = d.fomento.filter(x=>x.novas>0 || x.rec>0 || x.acum>0 || x.mul>0);
    if (!r.length) return polBlock('Fomento Rural', semReg, '<p class="pol-empty">Sem famílias atendidas pelo Fomento Rural.</p>', 'Fomento Rural');
    const acum = r.map(x=>x.acum).filter(v=>v!=null).slice(-1)[0];
    return polBlock('Fomento Rural', `${num(acum!=null?acum:sum(r,'novas'))} famílias atendidas no total · ${brlShort(sum(r,'rec'))}`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Novas no ano',f:x=>num(x.novas)},{h:'Acumulado',f:x=>num(x.acum)},{h:'Mulheres responsáveis',f:x=>num(x.mul)},{h:'Recursos',f:x=>brl(x.rec)}], r.slice().reverse())
      + `<p class="pol-tot">Recursos acumulados no período: <b>${brl(sum(r,'rec'))}</b>.</p>`, 'Fomento Rural');
  }
  function polProagro(d){
    const r = d.proagro.filter(x=>x.c>0);
    if (!r.length) return polBlock('Proagro', semReg, '<p class="pol-empty">Sem contratos de Proagro registrados.</p>', 'Proagro');
    const last = r[r.length-1];
    return polBlock('Proagro', `${num(last.c)} contrato${last.c>1?'s':''} em ${last.ano} · ${brlShort(last.v)} amparados`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Contratos',f:x=>num(x.c)},{h:'Área (ha)',f:x=>dec(x.ha)},{h:'Valor amparado',f:x=>brl(x.v)},{h:'Sinistros deferidos',f:x=>num(x.s)},{h:'Valor deferido',f:x=>brl(x.vd)}], r.slice().reverse())
      + `<p class="pol-tot">Acumulado: <b>${num(sum(r,'c'))}</b> contratos, <b>${num(sum(r,'s'))}</b> sinistros deferidos, <b>${brl(sum(r,'vd'))}</b> pagos em indenizações.</p>`, 'Proagro');
  }
  function polPNCF(d){
    const r = d.pncf;
    if (!r.length) return polBlock('Crédito Fundiário (PNCF)', semReg, '<p class="pol-empty">Sem contratos de crédito fundiário neste município.</p>', 'PNCF');
    return polBlock('Crédito Fundiário (PNCF)', `${num(sum(r,'c'))} contrato${sum(r,'c')>1?'s':''} · ${brlShort(sum(r,'v'))}`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Linha',f:x=>esc(x.linha),l:1},{h:'Contratos',f:x=>num(x.c)},{h:'Valor',f:x=>brl(x.v)}], r.slice().reverse())
      + `<p class="pol-tot">Total no período: <b>${num(sum(r,'c'))}</b> contratos, <b>${brl(sum(r,'v'))}</b>.</p>`, 'PNCF');
  }
  function polAssent(d){
    const a = d.assent;
    if (!a.n) return polBlock('Assentamentos da reforma agrária', semReg, '<p class="pol-empty">Nenhum projeto de assentamento do Incra neste município.</p>', 'Assentamentos');
    return polBlock('Assentamentos da reforma agrária', `${a.n} projeto${a.n>1?'s':''} · ${num(a.cap)} famílias (capacidade) · ${nf.format(Math.round(a.ha))} ha`,
      table([{h:'Projeto',f:x=>esc(x.nome),l:1},{h:'Tipo',f:x=>esc(x.tipo),l:1},{h:'Fase',f:x=>esc(x.fase),l:1},{h:'Criação',f:x=>esc(x.data),l:1},{h:'Famílias',f:x=>num(x.cap)},{h:'Área (ha)',f:x=>dec(x.ha)}], a.lista)
      + `<p class="pol-tot">Projetos criados entre <b>${a.de}</b> e <b>${a.ate}</b>. Capacidade total: <b>${num(a.cap)}</b> famílias em <b>${dec(a.ha)}</b> ha.</p>`, 'Assentamentos');
  }

  function polProinf(d){
    const r = d.proinf || [];
    if (!r.length) return polBlock('Proinf: infraestrutura nos territórios rurais', semReg, '<p class="pol-empty">Nenhum convênio do Proinf registrado neste município (2009 a 2020).</p>', 'Proinf');
    return polBlock('Proinf: infraestrutura nos territórios rurais', `${r.length} convênio${r.length>1?'s':''} · ${brlShort(sum(r,'v'))} de repasse`,
      table([{h:'Ano',f:x=>x.ano,l:1},{h:'Convênio',f:x=>esc(x.conv),l:1},{h:'Objeto',f:x=>esc(x.objeto),l:1,w:1},{h:'Proponente',f:x=>esc(x.prop),l:1,w:1},{h:'Repasse',f:x=>brl(x.v)},{h:'Parlamentar',f:x=>esc(x.parl||'–'),l:1,w:1}], r)
      + `<p class="pol-tot">Total repassado: <b>${brl(sum(r,'v'))}</b>. O Proinf foi uma linha de investimento do MDA nos territórios rurais, com projetos escolhidos pelos colegiados territoriais.</p>`, 'Proinf');
  }
  function politicasHtml(name){
    const d = POL.dados[name];
    if (!d) return '<div class="empty-state">Sem dados de políticas públicas para este município.</div>';
    const caf = POL.meta.CAF;
    return `<p class="pol-intro">Séries municipais de políticas da agricultura familiar e da reforma agrária. Toque em uma política para ver os valores ano a ano.${d.alto ? ' <span class="tag gold">Alto Sertão Sergipano</span>' : ''}</p>`
      + polProinf(d) + polGS(d) + polPronaf(d) + polPAA(d) + polFomento(d) + polProagro(d) + polPNCF(d) + polAssent(d)
      + (caf ? `<p class="pol-src pol-caf"><span class="label">CAF (Cadastro Nacional da Agricultura Familiar):</span> ${esc(caf.obs)}</p>` : '');
  }

  // centroide aproximado (caixa envolvente) para municípios sem projeto
  function centroidOf(name){
    const f = geojson.features.find(x=>x.properties.NM_MUN===name);
    if (!f) return null;
    const b = L.geoJSON(f).getBounds().getCenter();
    return [b.lat, b.lng];
  }

  // ---------- DIALOG ----------
  const overlay = document.getElementById('overlay');
  const dialogTitle = document.getElementById('dialogTitle');
  const dialogMeta = document.getElementById('dialogMeta');
  const dialogBody = document.getElementById('dialogBody');

  function fmtField(label, value){
    if (!value) return '';
    return `<p><span class="label">${label}:</span> ${value}</p>`;
  }

  function stClass(e){ return 'st-' + e.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z]+/g,'-'); }
  function vigencia(p){
    if (!p.vig_ini && !p.vig_fim) return '';
    const sit = p.situacao_vig ? ` (${p.situacao_vig.toLowerCase()})` : '';
    if (p.vig_ini && p.vig_fim) return `${p.vig_ini} a ${p.vig_fim}${sit}`;
    return (p.vig_fim ? `até ${p.vig_fim}` : `a partir de ${p.vig_ini}`) + sit;
  }

  function projetosHtml(projetos){
    if (!projetos) return `<div class="empty-state">Nenhum projeto do MDA identificado na planilha de projetos para este município. Veja a aba "Políticas públicas".</div>`;
    return projetos.map(p => `
        <div class="proj-card">
          <h3>${p.nome}</h3>
          <div class="tag-row">
            ${p.estagio ? `<span class="tag st ${stClass(p.estagio)}">${p.estagio}</span>` : ''}
            ${p.valor ? `<span class="tag gold">${String(p.valor).replace(/[,;\s]+$/,'')}</span>` : ''}
            ${p.orgao ? `<span class="tag">${p.orgao}</span>` : ''}
            ${p.processo ? `<span class="tag">Processo ${p.processo}</span>` : ''}
          </div>
          ${p.nota_local ? `<p style="background:#F3E2BC;border-radius:8px;padding:8px 10px;color:#5C4109;"><span class="label">Neste município:</span> ${p.nota_local}</p>` : ''}
          ${fmtField('Edital', p.edital)}
          ${fmtField('Proponente', p.proponente)}
          ${fmtField('Instrumento', p.instrumento)}
          ${fmtField('Objeto', p.objeto)}
          ${fmtField('Público-alvo', p.publico_alvo)}
          ${fmtField('Resultados esperados', p.resultados)}
          ${fmtField('Beneficiários em Sergipe', p.beneficiarios_se)}
          ${fmtField('Equipamentos adquiridos', p.equipamentos)}
          ${fmtField('Beneficiários (associações/cooperativas)', p.beneficiarios_nome)}
          ${fmtField('Valores e prazos', p.nota_valores)}
          ${fmtField('Vigência', vigencia(p))}
          ${fmtField('Atuação da SFDA-SE', p.papel_sfda)}
          ${fmtField('Observações', p.observacoes)}
        </div>
      `).join('');
  }

  function openDialog(name, tab){
    const projetos = municipiosComProjeto[name];
    dialogTitle.textContent = name;
    const terr = (POL.dados[name]||{}).territorio;
    const terrTxt = (terr && terr!=='Não territorializado') ? ` · Território da Cidadania ${terr}` : '';
    dialogMeta.textContent = (projetos
      ? `${projetos.length} projeto${projetos.length>1?'s':''} do MDA identificado${projetos.length>1?'s':''} neste município`
      : 'Nenhum projeto do MDA identificado neste município') + terrTxt;
    const nP = projetos ? projetos.length : 0;
    dialogBody.innerHTML = `
      <div class="tabs" role="tablist">
        <button class="tab" data-tab="proj" role="tab">Projetos do MDA (${nP})</button>
        <button class="tab" data-tab="pol" role="tab">Políticas públicas</button>
      </div>
      <div class="tab-panel" data-panel="proj">${projetosHtml(projetos)}</div>
      <div class="tab-panel" data-panel="pol">${politicasHtml(name)}</div>`;
    const show = tab || (projetos ? 'proj' : 'pol');
    const setTab = t => {
      dialogBody.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on', b.dataset.tab===t));
      dialogBody.querySelectorAll('.tab-panel').forEach(p=>p.classList.toggle('on', p.dataset.panel===t));
      dialogBody.scrollTop = 0;
    };
    dialogBody.querySelectorAll('.tab').forEach(b=>b.addEventListener('click', ()=>setTab(b.dataset.tab)));
    setTab(show);
    overlay.classList.add('open');
  }

  // ---------- PROGRAMAS SEM MUNICÍPIO DEFINIDO ----------
  function openSemMunicipio(){
    dialogTitle.textContent = 'Programas sem município definido';
    dialogMeta.textContent = `${programasSemMunicipio.length} programa${programasSemMunicipio.length>1?'s':''} do MDA em Sergipe cujos municípios ainda não foram definidos ou consolidados`;
    dialogBody.innerHTML = programasSemMunicipio.map(p => `
      <div class="proj-card">
        <h3>${p.nome}</h3>
        <div class="tag-row">
          ${p.estagio ? `<span class="tag st ${stClass(p.estagio)}">${p.estagio}</span>` : ''}
          ${p.valor_se ? `<span class="tag gold">${p.valor_se} em Sergipe</span>` : (p.valor_nacional ? `<span class="tag gold">${p.valor_nacional} (valor nacional)</span>` : '')}
          ${p.orgao ? `<span class="tag">${p.orgao}</span>` : ''}
          ${p.processo ? `<span class="tag">Processo ${p.processo}</span>` : ''}
        </div>
        ${fmtField('Edital', p.edital)}
        ${fmtField('Proponente', p.proponente)}
        ${fmtField('Instrumento', p.instrumento)}
        ${fmtField('Objeto', p.objeto)}
        ${fmtField('Situação em Sergipe', p.obs)}
        ${fmtField('Resultados', p.resultados)}
        ${fmtField('Atuação da SFDA-SE', p.papel_sfda)}
      </div>`).join('');
    overlay.classList.add('open');
  }
  const semBtn = document.getElementById('semMunBtn');
  if (semBtn){ document.getElementById('statSem').textContent = programasSemMunicipio.length; semBtn.addEventListener('click', openSemMunicipio); }

  document.getElementById('closeDialog').addEventListener('click', ()=> overlay.classList.remove('open'));
  overlay.addEventListener('click', (e)=>{ if (e.target === overlay) overlay.classList.remove('open'); });
  document.addEventListener('keydown', (e)=>{ if (e.key === 'Escape') overlay.classList.remove('open'); });

  // ---------- SEARCH (dropdown only, no persistent list) ----------
  const searchInput = document.getElementById('searchInput');
  const searchResults = document.getElementById('searchResults');

  function renderSearchResults(filter){
    const f = (filter||'').trim().toLowerCase();
    if (!f){
      searchResults.classList.remove('open');
      searchResults.innerHTML = '';
      return;
    }
    const norm = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const matches = allNames.filter(n => norm(n).includes(norm(f)));
    if (!matches.length){
      searchResults.innerHTML = `<div class="empty-state">Nenhum município encontrado.</div>`;
    } else {
      searchResults.innerHTML = matches.map(name => {
        const ps = municipiosComProjeto[name];
        return `
        <div class="muni-item" data-name="${name}">
          <div class="name">${name}${ps ? `<span class="badge">${ps.length}</span>` : ''}</div>
          <div class="count">${ps ? ps[0].nome + (ps.length>1 ? ' e outros' : '') : 'Sem projeto do MDA na planilha · ver políticas públicas'}</div>
        </div>`; }).join('');
      searchResults.querySelectorAll('.muni-item').forEach(el=>{
        el.addEventListener('click', ()=>{
          const name = el.getAttribute('data-name');
          openDialog(name);
          const c = centroids[name] || centroidOf(name);
          if (c) map.flyTo([c[0], c[1]], 10.5, { duration: 0.6 });
          searchInput.value = '';
          searchResults.classList.remove('open');
          searchResults.innerHTML = '';
        });
      });
    }
    searchResults.classList.add('open');
  }

  searchInput.addEventListener('input', (e)=> renderSearchResults(e.target.value));
  document.addEventListener('click', (e)=>{
    if (!e.target.closest('.search-box')) {
      searchResults.classList.remove('open');
    }
  });

  // mobile toggle
  const asideEl = document.getElementById('aside');
  document.getElementById('toggleAside').addEventListener('click', ()=> asideEl.classList.toggle('open'));
})();
