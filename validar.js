// Regras de integridade do controle documental.
// Mesmas regras da API anterior. O banco aplica a versão SQL equivalente (public.validar_controle).
// As mensagens citam apenas a posição do registro, nunca o conteúdo.

export const LIMITE_REGISTROS = 5000;
export const LIMITE_BYTES = 2000000;
export const CHAVES = ['rubrics', 'documents', 'drafts', 'batch', 'pending'];

export const linkValido = value => {
  if (typeof value !== 'string') return false;
  try { return ['https:', 'http:'].includes(new URL(value).protocol); }
  catch { return false; }
};
const texto = value => typeof value === 'string' && value.trim().length > 0;

export function motivoInvalido(data) {
  if (!data || typeof data !== 'object') return 'estrutura ausente';
  for (const k of CHAVES) {
    if (!Array.isArray(data[k])) return 'lista ausente: ' + k;
    if (data[k].length > LIMITE_REGISTROS) return 'lista acima do limite: ' + k;
  }
  const {rubrics, documents, drafts, batch, pending} = data;
  for (const [nome, items] of Object.entries({rubrics, documents, drafts, pending})) {
    const pos = items.findIndex(v => !v || typeof v.id !== 'string');
    if (pos >= 0) return nome + ' sem id na posição ' + (pos + 1);
    if (new Set(items.map(v => v.id)).size !== items.length) return nome + ' com id repetido';
  }
  if (new Set(rubrics.map(v => v.code?.trim?.().toLowerCase())).size !== rubrics.length) return 'código de rubrica repetido';
  let pos = rubrics.findIndex(v => !(texto(v.code) && texto(v.name) && ['validation', 'reviewed'].includes(v.state)));
  if (pos >= 0) return 'rubrica incompleta na posição ' + (pos + 1);
  const rubricIds = new Set(rubrics.map(v => v.id));
  for (const [nome, items] of Object.entries({documents, drafts, pending})) {
    pos = items.findIndex(v => !rubricIds.has(v.rubric));
    if (pos >= 0) return nome + ' sem rubrica válida na posição ' + (pos + 1);
  }
  const byId = new Map(documents.map(v => [v.id, v]));
  const supports = (id, rubric) => byId.get(id)?.rubric === rubric && linkValido(byId.get(id)?.url)
    && ['corrected', 'ready'].includes(byId.get(id)?.status);
  pos = documents.findIndex(v => !(texto(v.title)
    && ['missing', 'validation', 'corrected', 'ready'].includes(v.status)
    && (!v.url || linkValido(v.url))
    && (v.status === 'missing' || linkValido(v.url))
    && (v.version !== 'rectified' || !['corrected', 'ready'].includes(v.status)
      || (linkValido(v.original) && linkValido(v.origin) && v.original !== v.url))));
  if (pos >= 0) return 'documento inválido na posição ' + (pos + 1);
  pos = rubrics.findIndex(v => v.state === 'reviewed' && !(texto(v.note) && supports(v.evidence, v.id)));
  if (pos >= 0) return 'rubrica revisada sem evidência na posição ' + (pos + 1);
  pos = drafts.findIndex(v => !(texto(v.title) && Array.isArray(v.sources)
    && (!v.reviewed || (texto(v.body) && texto(v.basis) && v.sources.length && v.sources.every(id => supports(id, v.rubric))))));
  if (pos >= 0) return 'minuta inválida na posição ' + (pos + 1);
  pos = pending.findIndex(v => !(texto(v.title) && (!v.done || supports(v.evidence, v.rubric))));
  if (pos >= 0) return 'pendência inválida na posição ' + (pos + 1);
  if (data.sebrae !== undefined) {
    const {items, summary, folder} = data.sebrae || {};
    if (!Array.isArray(items) || items.length > documents.length
      || new Set(items.map(item => item?.documentId)).size !== items.length) return 'lista do Sebrae inválida';
    pos = items.findIndex(item => !(item && byId.has(item.documentId) && typeof item.release === 'boolean'
      && texto(item.title) && typeof item.note === 'string'));
    if (pos >= 0) return 'item do Sebrae inválido na posição ' + (pos + 1);
    if ((summary && !linkValido(summary)) || (folder && !linkValido(folder))) return 'link do Sebrae inválido';
  }
  if (data.manual !== undefined && (typeof data.manual !== 'object' || data.manual === null || Array.isArray(data.manual))) return 'manual inválido';
  if (new Set(batch).size !== batch.length) return 'lote com item repetido';
  pos = batch.findIndex(id => { const doc = byId.get(id); return !(doc?.status === 'ready' && !doc.internal); });
  if (pos >= 0) return 'item do lote não liberado na posição ' + (pos + 1);
  return null;
}

export const validar = data => motivoInvalido(data) === null;

export function contagens(data) {
  return {
    rubricas: data.rubrics.length,
    documentos: data.documents.length,
    pendencias: data.pending.length,
    minutas: data.drafts.length,
    lote: data.batch.length,
    itensSebrae: data.sebrae?.items?.length ?? 0
  };
}
