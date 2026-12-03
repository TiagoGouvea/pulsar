import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'../..'),harness=path.join(root,'harness-unified');
const require=createRequire(path.join(harness,'.harness/worktrees/curation-like-B/pulsar-unified/package.json'));
const {chromium,expect}=require('@playwright/test');
const {previewBackend}=await import(pathToFileURL(path.join(harness,'src/preview-backends.ts')));
const {seedPreviewDemo}=await import(pathToFileURL(path.join(harness,'src/emulator-demo.ts')));
const browser=await chromium.launch({headless:true});const sessions=[];const results=[];
try {
 for(const candidate of ['A','B']){
  const backend=previewBackend(candidate);const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'America/Sao_Paulo'});const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const signup=page.waitForResponse(response=>response.url().includes('accounts:signUp')&&response.request().method()==='POST');
  await page.goto('http://127.0.0.1:'+backend.frontendPort+'/dashboard');
  const authResponse=await signup;assert.ok(authResponse.url().startsWith(backend.authUrl+'/'));const account=await authResponse.json();assert.ok(account.localId);
  await expect(page.getByRole('heading',{name:'Descobertas do algoritmo'})).toBeVisible();sessions.push({candidate,backend,context,page,uid:account.localId,errors});
 }
 const seed=await seedPreviewDemo(harness,true);assert.equal(seed.results.length,2);
 for(const {candidate,backend,page,uid,errors} of sessions){
  let article=page.getByRole('article').filter({hasText:'Possível associação'}).first();await expect(article).toBeVisible();
  const button=article.getByRole('button',{name:/^Curtir/});await expect(button).toHaveAttribute('aria-pressed','false');await button.click();await expect(button).toHaveAttribute('aria-pressed','true',{timeout:15000});
  const endpoint=backend.firestoreUrl+'/v1/projects/'+backend.projectId+'/databases/(default)/documents/users/'+uid;
  const savedResponse=await fetch(endpoint+'/savedInsights',{headers:{authorization:'Bearer owner'}});assert.equal(savedResponse.status,200);const saved=await savedResponse.json();assert.equal(saved.documents?.length,1);
  const feedbackResponse=await fetch(endpoint+'/insightFeedback',{headers:{authorization:'Bearer owner'}});assert.equal(feedbackResponse.status,200);const feedback=await feedbackResponse.json();assert.equal(feedback.documents?.length,1);
  const snapshotId=saved.documents[0].name;
  await page.reload();article=page.getByRole('article').filter({hasText:'Possível associação'}).first();await expect(article.getByRole('button',{name:/^Curtir/})).toHaveAttribute('aria-pressed','true',{timeout:15000});
  const reloaded=await (await fetch(endpoint+'/savedInsights',{headers:{authorization:'Bearer owner'}})).json();assert.equal(reloaded.documents?.length,1);assert.equal(reloaded.documents[0].name,snapshotId);
  await page.screenshot({path:path.join(import.meta.dirname,'preview-isolado-'+candidate+'.png'),fullPage:true});assert.equal(errors.length,0,errors.join('\n'));
  results.push({candidate,projectId:backend.projectId,frontendPort:backend.frontendPort,authResponseFromOwnBackend:true,liked:true,savedSnapshots:1,feedbackDocuments:1,restoredAfterReload:true,sameSnapshotAfterReload:true,browserErrors:errors});
 }
 writeFileSync(path.join(import.meta.dirname,'preview-isolado-ui.json'),JSON.stringify({verifiedAt:new Date().toISOString(),results,additionalInferenceCalls:0},null,2)+'\n');console.log(JSON.stringify(results));
} finally {await browser.close();}
