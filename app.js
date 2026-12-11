import {motivoInvalido} from './validar.js';
// Versão pública e estática. Os dados publicados estão em dados.json.
// As alterações ficam salvas neste navegador até serem exportadas e publicadas no repositório.
const $ = selector => document.querySelector(selector);
const LOCAL = 'artemisia-controle-local';
let publicado = null;
const icons = {
  leaf:'<path d="M19 4c-8 0-13 4-13 10 0 3 2 5 5 5 6 0 10-6 9-15z"/><path d="M4 21 15 10M9 16v-4m3 1h4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
  pen:'<path d="m13 6 5 5M4 20l5-1 11-11-4-4L5 15z"/>',
  stack:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  print:'<path d="M6 8V3h12v5M6 16H3V8h18v8h-3M6 13h12v8H6zm11-2h1"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'
};
const icon = (name, size=20) => '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
const pages = [
  ['visao','Envios por rubrica','stack'],['rubricas','Acervo de rubricas','folder'],
  ['pendencias','Pendências','alert'],['manual','Manual do PRESTCONTAS','list'],
  ['documentos','Documentos e evidências','file'],['justificativas','Minutas e justificativas','pen'],
  ['protocolo','Índice do PRESTCONTAS','stack']
];
const mainPages = pages.slice(0,4);
const archivePages = new Set(['rubricas','documentos','justificativas']);
const statuses = {
  validation:['Em validação','amber'],
  missing:['Comprovante pendente','rose'],
  corrected:['Corrigido documentalmente','blue'],
  ready:['Liberado internamente · pronto para envio','green']
};
const types = ['Termo de Referência','Convite de cotação','Proposta','Recebimento de proposta','Mapa de cotação','Contrato','Retificação','Nota fiscal','Comprovante','Evidência de execução','Justificativa','Outros'];
const versions = {original:'Original',rectified:'Versão retificada',additional:'Documento complementar'};
const filters = {query:'',rubric:'',status:'',type:''};
const dialog = $('#editor');
let model;
let active = 'visao';
let selectedGuide = '';
let toastTimer;
let saving = false;

const h = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const btn = (label, action, options={}) => '<button type="button" class="btn '+(options.className || '')+'" data-action="'+action+'"'+(options.id ? ' data-id="'+h(options.id)+'"' : '')+(options.disabled ? ' disabled' : '')+'>'+(options.icon ? icon(options.icon,17) : '')+h(label)+'</button>';
const nav = (label,page,cls='btn light') => '<a class="'+cls+'" href="#'+page+'">'+h(label)+'</a>';
const badge = (text,tone='gray') => '<span class="badge '+tone+'">'+h(text)+'</span>';
const docBadge = status => badge(...statuses[status]);
const readyForBatch = doc => doc?.status==='ready' && !doc.internal;
const getRubric = id => model.data.rubrics.find(r => r.id === id);
const getDoc = id => model.data.documents.find(d => d.id === id);
const url = value => /^https?:\/\//i.test(value ?? '') ? value : '';
const docLink = (value, label) => url(value) ? '<a class="link" href="'+h(value)+'" target="_blank" rel="noopener noreferrer">'+h(label)+'</a>' : '';
const option = (value,label,selected) => '<option value="'+h(value)+'"'+(value === selected ? ' selected' : '')+'>'+h(label)+'</option>';
const rubricOptions = selected => model.data.rubrics.map(r=>option(r.id,r.code+' · '+r.name,selected)).join('');
const eligibleEvidence = rubric => model.data.documents.filter(d=>d.rubric===rubric && ['ready','corrected'].includes(d.status) && url(d.url));
const remain = () => model.data.pending.filter(p=>!p.done).length + model.data.documents.filter(d=>d.status==='missing').length;
const section = (title, description, actions='') => '<header class="section-head"><div><h1>'+h(title)+'</h1><p>'+h(description)+'</p></div><div class="actions">'+actions+'</div></header>';
const empty = (symbol, title, copy, action='') => '<div class="empty"><div class="tile sage">'+icon(symbol,23)+'</div><h3>'+h(title)+'</h3><p>'+h(copy)+'</p>'+action+'</div>';

function sidebar() {
  const section = archivePages.has(active) ? 'rubricas' : active==='protocolo' ? 'visao' : active;
  $('#sidebar').innerHTML = '<a class="brand" href="#visao"><span class="brand-icon">'+icon('leaf',25)+'</span><span><b>Artemísia</b><small>Prestação de contas</small></span></a>'+
    '<nav aria-label="Seções">'+mainPages.map(([key,label,i])=>'<a href="#'+key+'"'+(key===section ? ' aria-current="page"' : '')+'>'+icon(i,19)+'<span>'+label+'</span></a>').join('')+'</nav>'+
    '<div class="side-foot"><span class="side-icon">'+icon('lock',17)+'</span><div><strong>Projeto Artemísia</strong><small>Controle interno</small></div></div>';
}
const rubricNames = {
  '3.6':'Oficinas de saboaria natural',
  '3.7':'Implantação de canteiros',
  '3.10':'Certificação de produtos'
};
const rubricName = rubric => rubricNames[rubric.code] || rubric.name;

function shipmentEntries() {
  const entries = model.data.sebrae?.items || [];
  const titles = new Map(entries.filter(entry=>entry.release).map(entry=>[entry.documentId,entry.title]));
  const ready = model.data.batch.map(getDoc).filter(readyForBatch)
    .map((doc,index)=>({doc,title:titles.get(doc.id) || doc.title,ready:true,position:index+1}));
  const held = entries.filter(entry=>!entry.release)
    .map(entry=>({...entry,doc:getDoc(entry.documentId),ready:false}))
    .filter(entry=>entry.doc && !model.data.batch.includes(entry.doc.id));
  return [...ready,...held];
}

function shipmentFile(entry) {
  const heading='<div class="shipment-file-name"><strong>'+h(entry.title)+'</strong><small>'+h(entry.doc.type)+(entry.ready && entry.title!==entry.doc.title?' · '+h(entry.doc.title):'')+'</small></div>';
  return '<li class="shipment-file">'+(entry.ready?'<span class="shipment-position">'+h(String(entry.position).padStart(2,'0'))+'</span>':'')+
    heading+docLink(entry.doc.url,entry.ready?'Abrir PDF':'Ver para conferência')+
    (!entry.ready && entry.note ? '<p class="shipment-reason">'+h(entry.note)+'</p>' : '')+'</li>';
}

function overview() {
  const {rubrics}=model.data;
  const entries=shipmentEntries();
  const ready=entries.filter(entry=>entry.ready).length;
  const hold=entries.length-ready;
  const groups=rubrics.map(r=>({r,files:entries.filter(entry=>entry.doc.rubric===r.id)}));
  const visible=groups.filter(group=>group.files.length || selectedGuide===group.r.id);
  const outside=groups.filter(group=>!group.files.length && selectedGuide!==group.r.id);
  const groupContent=({r,files})=>{
    const approved=files.filter(file=>file.ready).map((file,index)=>({...file,position:index+1}));
    const held=files.filter(file=>!file.ready);
    const notes=model.data.documents.filter(doc=>doc.rubric===r.id && /\.txt$/i.test(doc.title) && url(doc.url));
    const counts=[approved.length ? approved.length+' '+(approved.length===1?'pronto':'prontos') : '',held.length ? held.length+' em conferência' : ''].filter(Boolean).join(' · ');
    const scope=r.code==='Demais'?'Demais':r.code;
    return '<details class="shipment-rubric"'+(r.id===selectedGuide?' open':'')+'><summary>'+
      '<span class="rubric-code">'+h(scope)+'</span><span class="shipment-rubric-name">'+h(rubricName(r))+'</span>'+
      '<span class="shipment-rubric-count">'+h(counts || 'Sem arquivo no lote')+'</span><span aria-hidden="true" class="shipment-chevron"></span></summary>'+
      (approved.length?'<ol class="shipment-files" aria-label="Arquivos prontos na ordem do lote">'+approved.map(shipmentFile).join('')+'</ol>':'')+
      (held.length?'<div class="shipment-held"><h3>Aguardam conferência</h3><ul class="shipment-files">'+held.map(shipmentFile).join('')+'</ul></div>':'')+
      (notes.length?'<div class="shipment-notes"><h3>Notas da técnica · consulta, não enviar</h3><ul class="shipment-files">'+notes.map(n=>'<li class="shipment-file"><div class="shipment-file-name"><strong>'+h(n.title)+'</strong><small>Apontamento da técnica</small></div>'+docLink(n.url,'Abrir nota')+'</li>').join('')+'</ul></div>':'')+
      '<div class="shipment-footer">'+nav('Abrir acervo da rubrica','documentos?rubrica='+encodeURIComponent(r.id),'btn plain')+
      nav('O que conferir','manual?rubrica='+encodeURIComponent(r.id),'btn plain')+
      docLink(r.source,'Pasta da Tabata')+'</div></details>';
  };
  return '<div class="shipment-workspace">'+section('Envios por rubrica','Abra a rubrica para ver os PDFs na ordem de anexação no PRESTCONTAS do Sebrae.')+
    '<div class="shipment-toolbar"><div class="actions">'+nav('Manual do PRESTCONTAS','manual','btn plain')+
      nav('Gerenciar índice','protocolo','btn plain')+
      btn('Exportar ordem de envio','csv',{icon:'download',className:'light',disabled:!ready})+'</div></div>'+
    '<div class="shipment-list-heading"><h2>Rubricas do lote</h2><p>'+h(ready)+' '+(ready===1?'arquivo pronto':'arquivos prontos')+
      (hold?' · '+h(hold)+' em conferência':'')+'</p></div>'+
    (visible.length?'<section class="card shipment-list" aria-label="Rubricas do lote">'+visible.map(groupContent).join('')+'</section>':
      '<section class="card">'+empty('file','O lote está vazio','Os documentos liberados para o PRESTCONTAS aparecerão aqui.')+'</section>')+
    (outside.length?'<details class="card shipment-other"><summary>Outras rubricas <span>'+outside.length+'</span></summary>'+
      '<div class="shipment-list">'+outside.map(groupContent).join('')+'</div></details>':'')+'</div>';
}

function rubricState(r) {
  return r.state === 'reviewed' ? badge('Conferência registrada','green') : badge('Em validação','amber');
}
const rubricLabel = id => { const r = getRubric(id); return r ? (r.code==='Demais' ? 'Demais rubricas' : 'Rubrica '+r.code) : ''; };
function rubricsPage() {
  return section('Acervo de rubricas','Consulte os arquivos de origem, as justificativas e o histórico de cada rubrica.',
    nav('Todos os documentos','documentos')+nav('Minutas e justificativas','justificativas')+btn('Nova rubrica','rubric',{icon:'plus',className:'primary'}))+
    '<div class="rubric-grid">'+model.data.rubrics.map(r=>'<article class="card rubric-card"><div class="row"><span class="rubric-code">'+h(r.code)+'</span>'+rubricState(r)+'</div><h2>'+h(rubricName(r))+'</h2><p>'+h(r.control)+'</p>'+
     (r.note ? '<p class="note"><strong>Registro da conferência</strong> '+h(r.note)+' '+docLink(getDoc(r.evidence)?.url,'Abrir evidência')+'</p>' : '')+
     '<div class="actions">'+btn('Editar rubrica','rubric',{id:r.id,className:'light',icon:'pen'})+
     '<a class="btn plain" href="#documentos?rubrica='+encodeURIComponent(r.id)+'">Ver documentos ('+model.data.documents.filter(d=>d.rubric===r.id).length+')</a></div>'+
     ((r.source || r.archive) ? '<div class="source-links">'+docLink(r.source,'Pasta da Tabata')+' '+docLink(r.archive,'Pacote institucional')+'</div>' : '')+'</article>').join('')+'</div>';
}
function documentRows() {
  const q = filters.query.toLocaleLowerCase('pt-BR').trim();
  const docs = model.data.documents.filter(d=>
    (!filters.rubric || d.rubric===filters.rubric) && (!filters.type || d.type===filters.type) && (!filters.status || d.status===filters.status) &&
    (!q || [d.title,d.note,getRubric(d.rubric)?.name,getRubric(d.rubric)?.code].join(' ').toLocaleLowerCase('pt-BR').includes(q)));
  if (!docs.length) return empty('file','Nenhum documento encontrado','Cadastre um documento, registre um comprovante pendente ou ajuste os filtros.',btn('Cadastrar documento','document',{className:'light',icon:'plus'}));
  return '<div class="table-scroll"><table><thead><tr><th>Documento</th><th>Rubrica</th><th>Tipo</th><th>Situação</th><th>Ações</th></tr></thead><tbody>'+docs.map(d=>'<tr><td><strong>'+h(d.title)+'</strong><div class="doc-links">'+docLink(d.url,'Abrir arquivo')+' '+docLink(d.original,'Original')+' '+docLink(d.origin,'Origem da retificação')+'</div><small>'+h(versions[d.version] || d.version)+(d.signed ? ' · Assinado' : '')+'</small>'+(d.note?'<p class="document-note">'+h(d.note)+'</p>':'')+'</td><td><span class="rubric-code">'+h(getRubric(d.rubric).code)+'</span></td><td>'+h(d.type)+'</td><td>'+docBadge(d.status)+'</td><td><div class="actions">'+btn('Editar','document',{className:'plain',id:d.id})+(readyForBatch(d) ? btn(model.data.batch.includes(d.id)?'No lote':'Incluir no lote','add-batch',{className:'light',id:d.id,disabled:model.data.batch.includes(d.id)}) : '')+'</div></td></tr>').join('')+'</tbody></table></div>';
}
function documentsPage() {
  return section('Documentos e evidências','Relacione os arquivos de origem e acompanhe a situação de cada documento.',btn('Cadastrar documento','document',{icon:'plus',className:'primary'}))+
    '<section class="card"><div class="filter-bar"><label>Buscar documento<div class="search">'+icon('search',18)+'<input id="query" placeholder="Nome ou rubrica" value="'+h(filters.query)+'"></div></label>'+
      '<label>Situação<select id="status">'+option('','Todas as situações',filters.status)+Object.entries(statuses).map(([v,s])=>option(v,s[0],filters.status)).join('')+'</select></label>'+
      '<label>Rubrica<select id="rubric">'+option('','Todas as rubricas',filters.rubric)+rubricOptions(filters.rubric)+'</select></label>'+
      '<label>Tipo de documento<select id="type">'+option('','Todos os tipos',filters.type)+types.map(t=>option(t,t,filters.type)).join('')+'</select></label></div>'+
      '<div id="document-rows" aria-live="polite">'+documentRows()+'</div></section>'+
      '<aside class="notice"><span class="tile sage">'+icon('lock',18)+'</span><div><b>Preservação dos originais</b><p>Os registros guardam links. Cadastre a retificação em uma entrada própria e vincule o original e a origem da alteração.</p></div></aside>';
}
function openItems() {
  return [...model.data.pending.filter(p=>!p.done),...model.data.documents.filter(d=>d.status==='missing').map(d=>({...d,detail:d.note,document:true}))];
}
function pendingsPage() {
  const item = p=>'<li><div><div class="row start"><span class="rubric-code">'+h(getRubric(p.rubric).code)+'</span>'+badge(p.done?'Resolvida':p.document?'Comprovante pendente':'Em aberto',p.done?'green':p.document?'rose':'amber')+'</div><h3>'+h(p.title)+'</h3><p>'+h(p.detail)+'</p>'+docLink(getDoc(p.evidence)?.url,'Abrir evidência da resolução')+'</div>'+btn(p.document?'Registrar comprovante':'Revisar',''+(p.document?'document':'pending'),{id:p.id,className:'light'})+'</li>';
  const unresolved = openItems();
  const resolved = model.data.pending.filter(p=>p.done);
  return section('Painel de pendências','Acompanhe os pontos em aberto, os comprovantes e a evidência de resolução.',btn('Nova pendência','pending',{icon:'plus',className:'primary'}))+
    '<section class="card"><div class="panel-head"><h2>Em aberto <span class="count">'+unresolved.length+'</span></h2></div>'+
    (unresolved.length?'<ul class="records">'+unresolved.map(item).join('')+'</ul>':empty('check','Sem pendências abertas','As pendências resolvidas aparecem abaixo.'))+'</section>'+
    (resolved.length?'<section class="card spaced"><div class="panel-head"><h2>Resolvidas internamente</h2></div><ul class="records">'+resolved.map(item).join('')+'</ul></section>':'');
}
function draftsPage() {
  return section('Minutas e justificativas','Redija a partir das evidências, registre o vínculo com cada fonte e revise antes de reutilizar.',btn('Nova minuta','draft',{icon:'plus',className:'primary'}))+
    (model.data.drafts.length ? '<div class="rubric-grid">'+model.data.drafts.map(d=>'<article class="card rubric-card"><div class="row"><span class="rubric-code">'+h(getRubric(d.rubric).code)+'</span>'+badge(d.reviewed?'Revisada internamente':'Em elaboração',d.reviewed?'green':'amber')+'</div>'+
      '<h2>'+h(d.title)+'</h2><p class="pre">'+h(d.body)+'</p>'+(d.basis?'<p class="note pre"><strong>Fundamentação das afirmações</strong>'+h(d.basis)+'</p>':'')+
      (d.sources.length?'<ul class="source-list">'+d.sources.map(id=>'<li>'+docLink(getDoc(id)?.url,getDoc(id)?.title || 'Evidência')+'</li>').join('')+'</ul>':'')+
      '<div class="actions">'+btn('Revisar','draft',{id:d.id,className:'light',icon:'pen'})+btn('Reutilizar','reuse',{id:d.id,className:'light',disabled:!d.reviewed})+
      btn('Copiar texto','copy',{id:d.id,className:'plain',disabled:!d.reviewed})+'</div></article>').join('')+'</div>' :
      '<section class="card">'+empty('pen','Nenhuma minuta cadastrada','Vincule evidências conferidas da rubrica e descreva como elas sustentam as afirmações do texto.',btn('Criar minuta','draft',{className:'light',icon:'plus'}))+'</section>');
}
const indexTypes = types;
function reviewDocuments() {
  return model.data.documents.filter(doc => doc.url && !doc.internal && ['corrected','validation'].includes(doc.status))
    .sort((a,b)=>getRubric(a.rubric).code.localeCompare(getRubric(b.rubric).code,'pt-BR',{numeric:true})
      || indexTypes.indexOf(a.type)-indexTypes.indexOf(b.type) || a.title.localeCompare(b.title,'pt-BR',{numeric:true}));
}
function reviewIndex() {
  const documents = reviewDocuments();
  if (!documents.length) return '';
  return '<section class="card spaced no-print"><div class="panel-head"><div><h2>Índice de pré-protocolo</h2><p>Documentos em revisão, na ordem sugerida de apresentação. A inclusão no lote depende da liberação interna.</p></div>'+
    btn('Exportar pré-protocolo','review-csv',{className:'light',icon:'download'})+'</div>'+
    '<div class="review-groups">'+model.data.rubrics.map(r=>{
      const items=documents.filter(d=>d.rubric===r.id);
      if(!items.length) return '';
      return '<details><summary><span class="rubric-code">'+h(r.code)+'</span> '+h(r.name)+' <span class="review-count">'+items.length+' links</span></summary>'+
        '<div class="table-scroll"><table><thead><tr><th>Ordem na rubrica</th><th>Documento</th><th>Situação</th><th>Link</th></tr></thead><tbody>'+
        items.map((d,index)=>'<tr><td>'+String(index+1).padStart(2,'0')+'</td><td>'+h(d.title)+'</td><td>'+docBadge(d.status)+'</td><td>'+docLink(d.url,'Abrir arquivo')+'</td></tr>').join('')+
        '</tbody></table></div></details>';
    }).join('')+'</div></section>';
}
function protocolPage() {
  const {batch,documents} = model.data;
  const eligible = documents.filter(d=>readyForBatch(d) && !batch.includes(d.id));
  return section('Lote de protocolo','Confira o índice de arquivos liberados para o PRESTCONTAS do Sebrae.',
    nav('Manual de envio','manual')+btn('Imprimir índice','print',{icon:'print',className:'light',disabled:!batch.length})+btn('Exportar CSV','csv',{icon:'download',className:'primary',disabled:!batch.length}))+
    '<section class="card"><div class="panel-head"><div><h2>Índice de anexação</h2><p>Projeto Artemísia · PRESTCONTAS do Sebrae</p></div>'+badge(batch.length+' '+(batch.length===1?'anexo':'anexos'),'gray')+'</div>'+
    (batch.length ? '<div class="table-scroll"><table id="index-table"><thead><tr><th>Ordem</th><th>Rubrica</th><th>Documento</th><th>Tipo</th><th>Link</th><th class="no-print">Organizar</th></tr></thead><tbody>'+
    batch.map((id,i)=>{const d=getDoc(id);return '<tr><td><strong>'+String(i+1).padStart(2,'0')+'</strong></td><td>'+h(getRubric(d.rubric).code)+'</td><td>'+h(d.title)+'</td><td>'+h(d.type)+'</td><td>'+docLink(d.url,'Abrir arquivo')+'<span class="print-url">'+h(d.url)+'</span></td><td class="no-print"><div class="actions">'+
    btn('Subir','up',{id,className:'plain',disabled:i===0})+btn('Descer','down',{id,className:'plain',disabled:i===batch.length-1})+btn('Retirar','remove-batch',{id,className:'light'})+'</div></td></tr>';}).join('')+'</tbody></table></div>' :
    empty('stack','O índice ainda está vazio','Inclua documentos aptos para organizar a ordem de apresentação.'))+'</section>'+
    '<section class="card spaced no-print"><div class="panel-head"><h2>Disponíveis para anexar</h2></div>'+
    (eligible.length?'<ul class="records">'+eligible.map(d=>'<li><div><strong>'+h(d.title)+'</strong><p>'+h(rubricLabel(d.rubric))+' · '+h(d.type)+'</p></div>'+btn('Incluir no lote','add-batch',{id:d.id,className:'light',icon:'plus'})+'</li>').join('')+'</ul>':
    '<div class="panel-footer"><p class="quiet">Nenhum documento apto disponível para inclusão.</p>'+nav('Ver documentos','documentos')+'</div>')+'</section>'+reviewIndex();
}
const rubricInstructions = {
  '2.01': ['Organizar o aditivo, o plano vigente e a memória de readequação.', 'Conferir a vigência, o escopo e as assinaturas do aditivo antes de liberar.'],
  '2.04': ['Ordenar proposta do IMC, mapa de cotação e justificativa cadastral, se exigida.', 'Conferir a origem da versão e reunir evidências de autonomia das cotações conforme o apontamento.'],
  '2.10': ['Separar as propostas de IMC, DaMatá e PRODI. Juntar contrato e justificativa cadastral somente quando estiverem liberados.', 'Conferir sala e contato do IMC, o e-mail da DaMatá e a proposta do PRODI de R$ 57.915,00 em três parcelas de R$ 19.305,00. Responder separadamente às coincidências cadastrais.'],
  '2.11': ['Anexar as propostas de IMC, DaMatá e PRODI. Acrescentar mapa, conciliação e comprovantes quando estiverem liberados.', 'Na proposta do PRODI, conferir duas parcelas de R$ 15.444,47 e uma de R$ 15.444,49, total de R$ 46.333,43. Tratar a autonomia das cotações e as evidências financeiras como conferências próprias.'],
  '3.2': ['Preparar proposta da Celeiro, comprovante de CNPJ e esclarecimento datado.', 'O CNPJ consta na proposta corrigida. Localizar a evidência da remessa anterior e identificar qual versão foi enviada.'],
  '3.3': ['Preparar propostas de Acesso e Gyander, mapa revisado e evidência da origem.', 'Conferir o telefone da Acesso, os R$ 59.500,00 da Gyander no mapa e a independência das cotações.'],
  '3.4': ['Preparar proposta Quitanda, mapa e justificativa, junto à conciliação do pagamento.', 'Conferir CNPJ 15.037.049/0002-77 e documentar a justificativa e o estorno.'],
  '3.6': ['Anexar a proposta corrigida. Juntar contrato assinado, TR, justificativa e evidências de execução quando estiverem liberados.', 'A proposta registra 20 oficinas de 4 horas, R$ 2.850,00 por oficina e total de R$ 57.000,00 em três parcelas. Tratar em separado a diferença para as 25 oficinas do TR e a comprovação da execução.'],
  '3.7': ['Preparar a proposta originalmente recebida, o contrato e as evidências para comparação.', 'Conferir data, objeto e preposto da proposta revisada antes de qualquer liberação.'],
  '3.8': ['Localizar a documentação de execução, nota fiscal e comprovantes de pagamento da rubrica.', 'Cruzar contratação, entrega, atesto e pagamento antes de liberar.'],
  '3.10': ['Separar contrato, nota fiscal, TED e esclarecimento da diferença.', 'Conciliar o contrato de R$ 53.915,00 com o TED de R$ 57.915,00, diferença de R$ 4.000,00. Confirmar o CNPJ no mapa antes de liberar.'],
  '3.11': ['Separar mapa atualizado, proposta PRODI e justificativa associada à NF 47, se aplicável.', 'Conferir CNPJ 49.088.954/0001-97 e valor de R$ 46.333,43. Formalizar a conciliação quando a NF 47 integrar o envio.']
};
const defaultInstructions = ['Separar as evidências da contratação, da execução e do pagamento aplicáveis à rubrica.', 'Conferir documentos, vigência e pendências antes de liberar o envio.'];

function protocolLinks() {
  const protocol = model.data.protocol || {};
  return [
    docLink(protocol.tabata, 'Pasta da Tabata'),
    docLink(protocol.folder, 'Pasta de protocolo'),
    docLink(protocol.summary, 'Quadro executivo'),
    docLink(protocol.annex, 'Anexo I'),
    docLink(protocol.reference, 'Referência geral do Sebrae/RJ')
  ].filter(Boolean).join('');
}
function manualPage() {
  const {rubrics}=model.data;
  const ready=shipmentEntries().filter(entry=>entry.ready);
  const shipment='visao';
  const steps=[
    ['Baixe os PDFs da rubrica','Em “Envios por rubrica”, abra a rubrica e baixe os arquivos do lote na ordem indicada. Itens em conferência ficam fora do envio.'],
    ['Abra a prestação no PRESTCONTAS','Acesse o PRESTCONTAS do Sebrae pelo acesso fornecido pelo Sebrae/RJ. Localize a prestação do Projeto Artemísia, convênio 390/24, e confira a etapa ou a diligência correspondente.'],
    ['Anexe os arquivos','Localize a rubrica ou o item da diligência correspondente no PRESTCONTAS. Anexe os PDFs conforme a ordem do índice. Se o sistema pedir competência, tipo de documento ou descrição, preencha conforme a solicitação e o comprovante.'],
    ['Revise, envie e guarde o recibo','Confira rubrica, nomes e legibilidade dos arquivos anexados. Depois de concluir o envio no PRESTCONTAS, guarde o recibo ou a confirmação e registre a data e o número apresentados pelo sistema.']
  ];
  const links=protocolLinks();
  return section('Manual do PRESTCONTAS do Sebrae','Roteiro do Projeto Artemísia para anexar os PDFs do convênio Sebrae/RJ 390/24. A liberação do lote é interna.',
    nav('Ver ordem de envio',shipment,'btn primary'))+
    '<section class="card guide-intro"><div class="panel-head"><h2>Como enviar uma rubrica</h2></div><ol class="guide-steps">'+
    steps.map(([title,copy])=>'<li><div><strong>'+h(title)+'</strong><p>'+h(copy)+'</p></div></li>').join('')+'</ol>'+
    (links?'<div class="panel-footer guide-links"><strong>Arquivos de referência</strong>'+links+'</div>':'')+'</section>'+
    '<section class="card spaced"><div class="panel-head"><div><h2>O que conferir por rubrica</h2><p>As quantidades abaixo correspondem ao lote do PRESTCONTAS do Sebrae.</p></div></div><div class="review-groups manual-groups">'+
    rubrics.map(r=>{
      const [sequence,check]=rubricInstructions[r.code] || defaultInstructions;
      const count=ready.filter(entry=>entry.doc.rubric===r.id).length;
      return '<details'+(r.id===selectedGuide?' open':'')+'><summary><span class="rubric-code">'+h(r.code)+'</span> '+h(rubricName(r))+' <span class="review-count">'+(count?count+(count===1?' pronto':' prontos'):'Sem arquivo no lote')+'</span></summary>'+
        '<div class="guide-rubric"><p><strong>Documentos para conferir</strong> '+h(sequence)+'</p><p><strong>Ponto de conferência</strong> '+h(check)+'</p><div class="actions">'+
        (count?nav('Abrir arquivos do lote',shipment+'?rubrica='+encodeURIComponent(r.id),'btn primary'):'')+
        nav('Ver acervo da rubrica','documentos?rubrica='+encodeURIComponent(r.id))+' '+docLink(r.source,'Pasta da Tabata')+'</div></div></details>';
    }).join('')+'</div></section>';
}

const views = {visao:overview,manual:manualPage,rubricas:rubricsPage,documentos:documentsPage,pendencias:pendingsPage,justificativas:draftsPage,protocolo:protocolPage};

function render() {
  sidebar();
  $('#breadcrumb').textContent=pages.find(([key])=>key===active)[1];
  $('#main').innerHTML=views[active]();
  if (active==='documentos') {
    for (const id of Object.keys(filters)) {
      $('#'+id).addEventListener(id==='query'?'input':'change',e=>{
        filters[id]=e.target.value;
        $('#document-rows').innerHTML=documentRows();
      });
    }
  }
}
function route() {
  const [path,query=''] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query);
  selectedGuide = params.get('rubrica') || '';
  active = Object.hasOwn(views,path) ? path : 'visao';
  if (active==='documentos') {
    filters.rubric=selectedGuide;
    filters.status=query==='ready' || params.get('status')==='ready' ? 'ready' : '';
    filters.query='';
    filters.type='';
  }
  document.body.classList.remove('menu-open');
  $('#menu-toggle').setAttribute('aria-expanded','false');
  if (model) render();
  window.scrollTo(0,0);
}

const input = (label,name,value='',attrs='') => '<label>'+h(label)+'<input name="'+name+'" value="'+h(value)+'" '+attrs+'></label>';
const textarea = (label,name,value='',attrs='') => '<label>'+h(label)+'<textarea name="'+name+'" '+attrs+'>'+h(value)+'</textarea></label>';
const select = (label,name,opts,attrs='') => '<label>'+h(label)+'<select name="'+name+'" '+attrs+'>'+opts+'</select></label>';
const checkbox = (label,name,checked) => '<label class="checkline"><input type="checkbox" name="'+name+'"'+(checked?' checked':'')+'>'+h(label)+'</label>';
const fieldRow = (...fields) => '<div class="field-row">'+fields.join('')+'</div>';
const saveRecord = (data,key,record) => {
  const index=data[key].findIndex(v=>v.id===record.id);
  if(index<0) data[key].push(record);
  else data[key][index]=record;
};
const uid = () => crypto.randomUUID();
const valueOf = (form,name) => String(form.get(name) ?? '').trim();

function edit(title,fields,submit,initialize) {
  dialog.innerHTML='<form id="edit-form"><div class="dialog-head"><h2 id="dialog-title">'+h(title)+'</h2><button type="button" class="icon-btn" aria-label="Fechar" data-action="close">'+icon('x')+'</button></div><div class="dialog-body">'+fields+
    '<p class="form-error" id="form-error" role="alert" hidden></p></div><div class="dialog-foot">'+btn('Cancelar','close',{className:'light'})+'<button type="submit" class="btn primary">Salvar</button></div></form>';
  const form=$('#edit-form');
  initialize?.(form);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(saving) return;
    const draft=structuredClone(model.data);
    const message=submit(new FormData(form),draft);
    if(message) return formError(message);
    form.querySelector('[type=submit]').disabled=true;
    const ok=await commit(draft,formError);
    form.querySelector('[type=submit]').disabled=false;
    if(ok) dialog.close();
  });
  dialog.showModal();
}
function formError(message) {
  const error=$('#form-error');
  error.hidden=false;
  error.textContent=message;
}
function notify(message) {
  clearTimeout(toastTimer);
  const toast=$('#toast');
  toast.textContent=message;
  toast.classList.add('shown');
  toastTimer=setTimeout(()=>toast.classList.remove('shown'),4200);
}
async function commit(data,onError=notify) {
  if(saving) return false;
  saving=true;
  try {
    await null;
    if(motivoInvalido(data)) throw new Error('Revise os vínculos, os links e as situações selecionadas antes de salvar.');
    const local=readLocal();
    if(local && local.revision!==model.revision) throw new Error('O controle foi alterado em outra aba. Recarregue a página antes de salvar.');
    model={revision:model.revision+1,data};
    writeLocal({base:publicado.revision,revision:model.revision,data});
    localBar();
    render();
    notify('Alteração salva neste navegador. Exporte o dados.json para publicar.');
    return true;
  } catch (error) {
    onError(error.message || 'Falha ao salvar. Tente novamente.');
    return false;
  } finally {
    saving=false;
  }
}
function evidenceOptions(rubric,selected) {
  return option('','Selecione a evidência',selected)+eligibleEvidence(rubric).map(d=>option(d.id,d.title,selected)).join('');
}
function editRubric(id) {
  const r=getRubric(id) || {id:uid(),code:'',name:'',control:'',state:'validation',note:'',evidence:''};
  edit(id?'Editar rubrica':'Nova rubrica',
    fieldRow(input('Código da rubrica','code',r.code,'required maxlength="24" placeholder="Ex. 3.8"'),
      input('Nome ou ponto de controle','name',r.name,'required maxlength="150"'))+
    textarea('O que precisa ser conferido','control',r.control,'required maxlength="2500"')+
    select('Situação documental','state',option('validation','Em validação',r.state)+option('reviewed','Conferência registrada',r.state))+
    textarea('Registro da conferência','note',r.note,'maxlength="3500"')+
    select('Evidência da conferência','evidence',evidenceOptions(r.id,r.evidence)),
    (f,data)=>{
      const code=valueOf(f,'code'), name=valueOf(f,'name'), control=valueOf(f,'control'), state=f.get('state'), note=valueOf(f,'note'), evidence=valueOf(f,'evidence');
      if(!code || !name || !control) return 'Preencha o código, o nome e o ponto de controle.';
      if(data.rubrics.some(item=>item.id!==r.id && item.code.toLowerCase()===code.toLowerCase())) return 'Já existe uma rubrica com esse código.';
      if(state==='reviewed' && (!note || !evidence)) return 'Vincule a evidência e registre a conclusão da conferência.';
      saveRecord(data,'rubrics',{...r,code,name,control,state,note,evidence});
    });
}
function editDocument(id) {
  const d=getDoc(id) || {id:uid(),rubric:filters.rubric || model.data.rubrics[0].id,title:'',type:'Evidência de execução',status:'validation',version:'original',signed:false,url:'',original:'',origin:'',note:''};
  edit(id?'Editar documento':'Cadastrar documento',
    input('Título do documento','title',d.title,'required maxlength="180"')+
    fieldRow(select('Rubrica','rubric',rubricOptions(d.rubric),'required'),select('Tipo','type',types.map(t=>option(t,t,d.type)).join('')))+
    fieldRow(select('Situação','status',Object.entries(statuses).map(([key,s])=>option(key,s[0],d.status)).join('')),select('Versão','version',Object.entries(versions).map(([key,label])=>option(key,label,d.version)).join('')))+
    input('Link do documento','url',d.url,'type="url" maxlength="2048" placeholder="https://…"')+
    '<div id="origin-fields">'+input('Link do documento original','original',d.original,'type="url" maxlength="2048"')+
    input('Link da evidência de origem da retificação','origin',d.origin,'type="url" maxlength="2048"')+'</div>'+
    checkbox('Documento assinado','signed',d.signed)+
    textarea('Observações de conferência ou comprovante a localizar','note',d.note,'maxlength="3500"')+
    '<p class="field-help">A situação registra a conferência interna. O cadastro guarda referências aos arquivos de origem.</p>',
    (f,data)=>{
      const updated={...d,signed:f.has('signed')};
      for(const key of ['rubric','title','type','status','version','url','original','origin','note']) updated[key]=valueOf(f,key);
      if(!updated.title) return 'Informe o título do documento.';
      const driveId = value => {
        try {
          const link = new URL(value);
          if (!['drive.google.com','docs.google.com'].includes(link.hostname)) return null;
          return link.pathname.match(/\/d\/([\w-]+)/)?.[1] || link.searchParams.get('id');
        } catch { return null; }
      };
      const sourceId = driveId(updated.url);
      if(updated.url && data.documents.some(item=>item.id!==updated.id && (item.url===updated.url || (sourceId && driveId(item.url)===sourceId)))) {
        return 'Este arquivo já está vinculado ao controle.';
      }
      if(['url','original','origin'].some(k=>updated[k] && !url(updated[k]))) return 'Use links que comecem com https:// ou http://.';
      if(updated.status!=='missing' && !url(updated.url)) return 'Informe o link do documento ou marque Comprovante pendente.';
      if(updated.version==='rectified' && ['corrected','ready'].includes(updated.status) &&
        (!updated.original || !updated.origin || updated.original===updated.url)) return 'Vincule o original e a evidência da origem. Use links distintos para o original e a retificação.';
      if(updated.version!=='rectified') { updated.original=''; updated.origin=''; }
      saveRecord(data,'documents',updated);
      const sourceChanged = ['rubric','title','type','status','version','signed','url','original','origin','note'].some(key=>d[key]!==updated[key]);
      if(updated.status!=='ready' || ['rubric','version','url','original','origin'].some(key=>d[key]!==updated[key])) data.batch=data.batch.filter(item=>item!==d.id);
      if(id && sourceChanged) {
        for(const draft of data.drafts.filter(v=>v.sources.includes(id))) {
          draft.reviewed=false;
          if(d.rubric!==updated.rubric) draft.sources=draft.sources.filter(item=>item!==id);
        }
        for(const issue of data.pending.filter(v=>v.evidence===id)) {
          issue.done=false;
          if(d.rubric!==updated.rubric) issue.evidence='';
        }
        for(const r of data.rubrics.filter(v=>v.evidence===id)) {
          r.state='validation';
          if(d.rubric!==updated.rubric) r.evidence='';
        }
      }
    },
    form=>{
      const sync=()=>{ $('#origin-fields').hidden=form.elements.version.value!=='rectified'; };
      form.elements.version.addEventListener('change',sync);
      sync();
    });
}
function editPending(id) {
  const p=model.data.pending.find(item=>item.id===id) || {id:uid(),rubric:model.data.rubrics[0].id,title:'',detail:'',done:false,evidence:''};
  edit(id?'Revisar pendência':'Nova pendência',
    input('Pendência','title',p.title,'required maxlength="180"')+
    select('Rubrica','rubric',rubricOptions(p.rubric),'required')+
    textarea('Documento a localizar ou conferência necessária','detail',p.detail,'required maxlength="3500"')+
    select('Evidência da resolução','evidence',evidenceOptions(p.rubric,p.evidence))+
    checkbox('Registrar como resolvida internamente','done',p.done),
    (f,data)=>{
      const title=valueOf(f,'title'),detail=valueOf(f,'detail'),rubric=valueOf(f,'rubric'),evidence=valueOf(f,'evidence'),done=f.has('done');
      if(!title || !detail) return 'Descreva a pendência e a conferência necessária.';
      if(done && !evidence) return 'Vincule a evidência para registrar a resolução.';
      saveRecord(data,'pending',{...p,title,detail,rubric,evidence,done});
    },
    form=>form.elements.rubric.addEventListener('change',()=>{
      form.elements.evidence.innerHTML=evidenceOptions(form.elements.rubric.value,'');
    }));
}
function editDraft(id,reuse=false) {
  const source=model.data.drafts.find(item=>item.id===id);
  const d=source ? (reuse ? {...source,id:uid(),title:source.title+' (cópia)',reviewed:false} : source) :
    {id:uid(),rubric:model.data.rubrics[0].id,title:'',body:'',basis:'',sources:[],reviewed:false};
  const checklist=(r,selected)=>{
    const docs=model.data.documents.filter(item=>item.rubric===r && item.url && !item.internal);
    return docs.length?docs.map(e=>'<label class="checkline"><input type="checkbox" name="sources" value="'+h(e.id)+'"'+(selected.includes(e.id)?' checked':'')+'><span>'+h(e.title)+' · '+h(statuses[e.status][0])+'</span></label>').join(''):
      '<p class="field-help">Cadastre uma evidência conferida nesta rubrica para vinculá-la à minuta.</p>';
  };
  edit(reuse?'Reutilizar minuta':id?'Revisar minuta':'Nova minuta',
    input('Título da justificativa','title',d.title,'required maxlength="180"')+select('Rubrica','rubric',rubricOptions(d.rubric),'required')+
    textarea('Texto da justificativa','body',d.body,'maxlength="12000" rows="5"')+
    '<fieldset><legend>Evidências vinculadas</legend><div id="evidence-list">'+checklist(d.rubric,d.sources)+'</div></fieldset>'+
    textarea('Como as evidências sustentam as afirmações','basis',d.basis,'maxlength="6000" placeholder="Indique o documento e o trecho, página ou dado que sustenta cada afirmação."')+
    checkbox('Confirmei que as afirmações estão respaldadas pelas fontes vinculadas','reviewed',d.reviewed),
    (f,data)=>{
      const rubric=valueOf(f,'rubric'),title=valueOf(f,'title'),body=valueOf(f,'body'),basis=valueOf(f,'basis'),sources=f.getAll('sources'),reviewed=f.has('reviewed');
      if(!title) return 'Informe o título da minuta.';
      if(reviewed && (!body || !basis || !sources.length)) return 'Para concluir a revisão, preencha o texto e a fundamentação e vincule a evidência.';
      if(reviewed && sources.some(id=>!eligibleEvidence(rubric).some(doc=>doc.id===id))) return 'Conclua a conferência dos documentos vinculados antes de revisar o texto.';
      saveRecord(data,'drafts',{...d,rubric,title,body,basis,sources,reviewed});
    },form=>{
      form.elements.rubric.addEventListener('change',()=>{
        $('#evidence-list').innerHTML=checklist(form.elements.rubric.value,[]);
      });
      form.addEventListener('input',event=>{
        if(event.target.name!=='reviewed') form.elements.reviewed.checked=false;
      });
    });
}
async function changeBatch(action,id) {
  const data=structuredClone(model.data);
  const position=data.batch.indexOf(id);
  if(action==='add-batch' && position<0 && readyForBatch(getDoc(id))) data.batch.push(id);
  if(action==='remove-batch' && position>=0) data.batch.splice(position,1);
  if(action==='up' || action==='down') {
    const target=position+(action==='up'?-1:1);
    if(position<0 || target<0 || target>=data.batch.length) return;
    [data.batch[position],data.batch[target]]=[data.batch[target],data.batch[position]];
  }
  await commit(data);
}
function exportCsv(review=false) {
  const rows=[['Ordem','Rubrica','Documento','Tipo','Situação','Link']];
  const documents=review ? reviewDocuments() : model.data.batch.map(getDoc);
  let lastRubric = '';
  let sequence = 0;
  for (const document of documents) {
    if (review && document.rubric !== lastRubric) sequence = 0;
    lastRubric = document.rubric;
    rows.push([++sequence,getRubric(document.rubric).code,document.title,document.type,statuses[document.status][0],document.url]);
  }
  downloadCsv(rows,review ? 'Artemisia_pre_protocolo_PRESTCONTAS_Sebrae.csv' : 'Artemisia_indice_PRESTCONTAS_Sebrae.csv');
}
function downloadCsv(rows, filename) {
  const cell=value=>{
    const text=String(value);
    return '"'+(/^[\s]*[=+@\-]|^[\t\r]/.test(text)?"'":'')+text.replaceAll('"','""')+'"';
  };
  const blob=new Blob(['\ufeff',rows.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
async function copyDraft(id) {
  const d=model.data.drafts.find(item=>item.id===id);
  if(!d?.reviewed) return;
  const sources=d.sources.map(source=>{ const evidence=getDoc(source); return evidence.title+' — '+evidence.url; }).join('\n');
  try {
    await navigator.clipboard.writeText(d.body+'\n\nEvidências vinculadas\n'+sources);
    notify('Texto e links copiados.');
  } catch {
    notify('A área de transferência está indisponível.');
  }
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-action]');
  if(!control || control.disabled) return;
  const {action,id} = control.dataset;
  const handlers={
    rubric:()=>editRubric(id), document:()=>editDocument(id), pending:()=>editPending(id), draft:()=>editDraft(id),
    reuse:()=>editDraft(id,true), copy:()=>copyDraft(id), close:()=>{if(!saving) dialog.close();},
    print:()=>window.print(), csv:()=>exportCsv(), 'review-csv':()=>exportCsv(true), retry:load,
    'add-batch':()=>changeBatch(action,id), 'remove-batch':()=>changeBatch(action,id),
    up:()=>changeBatch(action,id), down:()=>changeBatch(action,id),
    'export-json':exportJson, 'discard-local':discardLocal, 'import-json':importJson
  };
  handlers[action]?.();
});
dialog.addEventListener('cancel',e=>{if(saving) e.preventDefault();});
$('#menu-toggle').innerHTML=icon('menu');
$('#menu-toggle').addEventListener('click',e=>e.currentTarget.setAttribute('aria-expanded',String(document.body.classList.toggle('menu-open'))));
function readLocal() {
  try { const value=JSON.parse(localStorage.getItem(LOCAL) || 'null'); return value && Array.isArray(value.data?.rubrics) ? value : null; }
  catch { return null; }
}
function writeLocal(value) {
  try { localStorage.setItem(LOCAL,JSON.stringify(value)); }
  catch { throw new Error('O navegador não permitiu salvar. Exporte o dados.json para não perder a alteração.'); }
}
function localBar() {
  const local=readLocal();
  const bar=$('#internal');
  if(!local) { bar.innerHTML=icon('lock',14)+'<span>Versão publicada · revisão '+h(publicado?.revision ?? '')+'</span>'+
    '<button type="button" class="btn plain" data-action="import-json">Importar dados.json</button>'; return; }
  const stale=local.base!==publicado.revision;
  bar.innerHTML='<span class="local-flag">'+(stale?'Alterações locais sobre uma versão anterior':'Alterações não publicadas')+'</span>'+
    '<button type="button" class="btn light" data-action="export-json">'+icon('download',16)+'Baixar dados.json</button>'+
    '<button type="button" class="btn plain" data-action="discard-local">Descartar</button>';
}
function exportJson() {
  const blob=new Blob([JSON.stringify({revision:model.revision,data:model.data})+'\n'],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='dados.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function discardLocal() {
  if(!confirmDiscard()) return;
  localStorage.removeItem(LOCAL);
  model=structuredClone(publicado);
  localBar();
  render();
  notify('Alterações locais descartadas.');
}
function confirmDiscard() {
  return window.confirm('Descartar as alterações feitas neste navegador e voltar à versão publicada?');
}
function importJson() {
  const input=document.createElement('input');
  input.type='file';
  input.accept='application/json,.json';
  input.addEventListener('change',async()=>{
    try {
      const value=JSON.parse(await input.files[0].text());
      if(!Number.isSafeInteger(value.revision) || motivoInvalido(value.data)) throw new Error();
      writeLocal({base:publicado.revision,revision:value.revision,data:value.data});
      model={revision:value.revision,data:value.data};
      localBar();
      render();
      notify('Arquivo importado neste navegador.');
    } catch {
      notify('O arquivo não é uma exportação válida do painel.');
    }
  });
  input.click();
}
window.addEventListener('storage',event=>{ if(event.key===LOCAL) notify('O controle foi alterado em outra aba. Recarregue a página.'); });
window.addEventListener('hashchange',route);
async function load() {
  try {
    const response=await fetch('./dados.json',{cache:'no-store'});
    if(!response.ok) throw new Error();
    publicado=await response.json();
    const local=readLocal();
    model=local ? {revision:local.revision,data:local.data} : structuredClone(publicado);
    localBar();
    route();
  } catch {
    $('#main').innerHTML='<section class="card">'+empty('alert','Controle indisponível','Tente carregar os registros novamente.',btn('Tentar novamente','retry',{className:'primary'}))+'</section>';
  }
}
load();
