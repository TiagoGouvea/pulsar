import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '../..');
const harness = path.join(root, 'harness-unified');
const { previewBackend } = await import(pathToFileURL(path.join(harness, 'src/preview-backends.ts')));
const { firestoreValue } = await import(pathToFileURL(path.join(harness, 'src/emulator-demo.ts')));
const models = {};
for (const id of ['A', 'B']) models[id] = await import(pathToFileURL(path.join(harness, '.harness/worktrees/curation-like-' + id, 'pulsar-unified/src/features/curation/model.ts')));
const insight = { key: 'association:exercise:energy', evidenceVersion: 'association:exercise:energy#v1', kind: 'association', insightClass: 'association', quality: 'exploratory', noveltyDate: '2026-11-20', strength: 1, orderSample: 20, factorId: 'exercise', resultId: 'energy', pairedDays: 20, period: { from: '2026-11-01', to: '2026-11-20' }, rule: 'booleanFactorScale010Result', trueDays: 10, falseDays: 10, trueResultMean: 7, falseResultMean: 5, difference: 2, threshold: 1.5, standardDeviation: null };
const description = { category: 'Possível associação', sigil: null, headline: 'Exercício e energia', metric: null, basis: '20 dias', filtro: null, limitation: null, ressalva: null, detail: [] };
const a = models.A.buildSavedInsightDraft(insight, description);
const b = models.B.buildSavedInsightDraft(insight, description, '{{0}} e {{1}}');
assert.equal(models.A.validateSavedInsightDraft(a), null);
assert.equal(models.B.validateSavedInsightDraft(b), null);
const accounts = {};
for (const candidate of ['A','B']) {
 const backend = previewBackend(candidate);
 const response = await fetch(backend.authUrl + '/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({returnSecureToken:true}) });
 assert.equal(response.status,200); accounts[candidate] = await response.json();
}
async function commit(candidate,draft) {
 const backend=previewBackend(candidate),user=accounts[candidate];
 const prefix='projects/'+backend.projectId+'/databases/(default)/documents/users/'+user.localId;
 const fields = value=>Object.fromEntries(Object.entries(value).map(([key,v])=>[key,firestoreValue(v)]));
 const writes=[{update:{name:prefix+'/savedInsights/si'+insight.key+'#'+insight.evidenceVersion,fields:fields(draft)},updateTransforms:[{fieldPath:'likedAt',setToServerValue:'REQUEST_TIME'}]},{update:{name:prefix+'/insightFeedback/fb'+insight.key+'#'+insight.evidenceVersion,fields:fields({hypothesisKey:insight.key,evidenceVersion:insight.evidenceVersion,action:'liked'})},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}];
 const response=await fetch(backend.firestoreUrl+'/v1/projects/'+backend.projectId+'/databases/(default)/documents:commit',{method:'POST',headers:{authorization:'Bearer '+user.idToken,'content-type':'application/json'},body:JSON.stringify({writes})});
 return {status:response.status,body:await response.json()};
}
const ownA=await commit('A',a);assert.equal(ownA.status,200,JSON.stringify(ownA));
const wrongA=await commit('B',a);assert.equal(wrongA.status,403,JSON.stringify(wrongA));
const ownB=await commit('B',b);assert.equal(ownB.status,200,JSON.stringify(ownB));
const aBackend=previewBackend('A'), bBackend=previewBackend('B');
const cross=await fetch(bBackend.firestoreUrl+'/v1/projects/'+aBackend.projectId+'/databases/(default)/documents/users/'+accounts.A.localId+'/savedInsights',{headers:{authorization:'Bearer owner'}});
assert.equal(cross.status,200);const crossDocs=await cross.json();assert.equal(crossDocs.documents?.length??0,0);
const report={date:new Date().toISOString(),candidateRevisions:{A:'07c778d4a54e203c6f80344e0dc3044743550417',B:'ab9302f75b922c14450c9adcf0f5a8d8625d78a0'},usesActualCandidateDraftBuilders:true,cases:{AWithOwnBackend:ownA.status,AWithBBackend:wrongA.status,BWithOwnBackend:ownB.status},wrongBackendError:wrongA.body.error?.message,crossBackendDocuments:crossDocs.documents?.length??0,interpretation:'Environmental incompatibility reproduced. The historic human click error itself had no captured network trace; do not attribute that observation to a model defect.',additionalInferenceCalls:0};
writeFileSync(path.join(import.meta.dirname,'repro-preview-isolation.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
