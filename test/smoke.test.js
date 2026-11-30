const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
test('app files exist',()=>{for(const f of ['index.html','server.js','sw.js','manifest.json'])assert.ok(fs.existsSync(path.join(__dirname,'..',f)))});
test('progress dashboard exists',()=>{const t=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');assert.match(t,/renderProgress/);assert.match(t,/saveScoreHistory/);assert.match(t,/progressSummary/);assert.match(t,/grammarTrend/)});
test('server exposes secure endpoints',()=>{const t=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');assert.match(t,/api\/tutor/);assert.match(t,/api\/pronunciation/);assert.match(t,/zod/);assert.match(t,/express-rate-limit/);assert.match(t,/helmet/)});
