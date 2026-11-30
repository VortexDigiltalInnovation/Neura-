const express=require('express');const path=require('path');const OpenAI=require('openai');const app=express();app.use(express.json());app.use(express.static(path.join(__dirname,'public')));
function c(k){return new OpenAI({apiKey:k||process.env.OPENROUTER_API_KEY,baseURL:'https://openrouter.ai/api/v1',defaultHeaders:{'HTTP-Referer':'http://localhost:3001','X-Title':'NEURA'}})}
app.get('/api/health',(q,r)=>r.json({ok:true,version:'1.27.0',hasKey:!!process.env.OPENROUTER_API_KEY}));
app.post('/api/tutor',async(q,r)=>{try{const{message='',history=[],level='A2',scenario='free talk',explanationLanguage='it',apiKey=''}=q.body;if(!message.trim())return r.status(400).json({error:'Scrivi un messaggio.'});
const sys=`Sei NEURA, tutor di inglese. Livello: ${level}. Scenario: ${scenario}. Rispondi in inglese semplice, correggi gli errori e dai un consiglio pratico. Spiegazioni in ${explanationLanguage==='en'?'inglese':'italiano semplice e naturale'}. Formato: English reply. Correction. Tip.`;
const res=await c(apiKey).chat.completions.create({model:process.env.OPENROUTER_MODEL||'openai/gpt-4o-mini',messages:[{role:'system',content:sys},...history.slice(-8).map(m=>({role:m.role,content:m.text})),{role:'user',content:message}],temperature:.6,max_tokens:350});
r.json({reply:res.choices[0].message.content})}catch(e){r.status(500).json({error:e.message||'Errore OpenRouter'})}});
app.listen(process.env.PORT||3001,()=>console.log('NEURA v1.27'));
