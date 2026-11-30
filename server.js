require('dotenv').config();
const express=require('express'),cors=require('cors'),path=require('path'),OpenAI=require('openai');
const app=express();app.use(cors());app.use(express.json({limit:'32kb'}));app.use(express.static(path.join(__dirname)));
const PORT=process.env.PORT||3001,MODEL=process.env.OPENROUTER_MODEL||'openai/gpt-4o-mini';
const client=k=>k?new OpenAI({apiKey:k,baseURL:'https://openrouter.ai/api/v1',defaultHeaders:{'HTTP-Referer':'http://localhost:'+PORT,'X-Title':'NEURA English Tutor'}}):null;
app.get('/api/health',(req,res)=>res.json({ok:true,aiConfigured:Boolean(process.env.OPENROUTER_API_KEY),model:MODEL}));
app.post('/api/tutor',async(req,res)=>{
 const{message,scenario='free talk',level='A2',history=[],explanationLanguage='it',focus={},apiKey=''}=req.body||{};
 if(!message||typeof message!=='string'||!message.trim())return res.status(400).json({error:'Scrivi una frase in inglese.'});
 const c=client(process.env.OPENROUTER_API_KEY||apiKey);
 if(!c)return res.status(503).json({error:'AI non configurata: aggiungi OPENROUTER_API_KEY nel file .env.',code:'AI_NOT_CONFIGURED'});
 const role=scenario==='train station'?'The USER is the ticket-office operator. You are the traveler/customer: ask about tickets, platforms, times, delays and routes. Never answer as the operator.':'a warm English tutor for Italian speakers.';
 const f=focus||{};
 const system=['You are NEURA, '+role,'Student CEFR level: '+level+'. Scenario: '+scenario+'.',f.lesson?'Current lesson focus: '+f.lesson+'.':'',(f.errors||[]).length?'Frequent errors to address when relevant: '+f.errors.join('; ')+'.':'',(f.vocabulary||[]).length?'Recent vocabulary (use naturally, max two): '+f.vocabulary.join(', ')+'.':'',
 'Read the latest message in the context of the whole conversation and answer exactly what the student said. Never ignore it.','Speak simple natural English suited to the level. If the student writes Italian, encourage English and give a starter sentence.',
 explanationLanguage==='it'?'Explain corrections in natural idiomatic Italian, like a friendly Italian English teacher. Never translate literally.':'Explain corrections in simple English.',
 'If the sentence has a mistake: 1) give the corrected sentence, 2) explain briefly, 3) continue the roleplay. If correct, praise briefly and continue.','Always end with ONE short relevant question. Maximum 90 words.'].filter(Boolean).join('\n');
 const hist=(Array.isArray(history)?history:[]).filter(m=>m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string').slice(-14).map(m=>({role:m.role,content:m.content.slice(0,2000)}));
 try{
  const out=await c.chat.completions.create({model:MODEL,temperature:.7,max_tokens:340,messages:[{role:'system',content:system},...hist,{role:'user',content:message.trim().slice(0,2000)}]});
  const reply=out?.choices?.[0]?.message?.content?.trim();if(!reply)throw new Error('Empty response');
  res.json({reply});
 }catch(e){console.error(e?.message||e);const s=e?.status||500;
  res.status(s>=400&&s<600?s:500).json({error:s===401?'Chiave OpenRouter non valida.':s===429?'Limite OpenRouter raggiunto.':'Impossibile contattare il tutor AI.',code:'AI_REQUEST_FAILED'});}
});
app.listen(PORT,()=>console.log('NEURA v2.3 running: http://localhost:'+PORT));
