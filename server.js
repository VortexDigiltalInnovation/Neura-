require('dotenv').config();
const express=require('express');
const cors=require('cors');
const path=require('path');
const OpenAI=require('openai');

const app=express();
app.use(cors());
app.use(express.json({limit:'32kb'}));
app.use(express.static(path.join(__dirname)));

const PORT=process.env.PORT||3001;
const MODEL=process.env.OPENROUTER_MODEL||'openai/gpt-4o-mini';

function getClient(){
  const apiKey=process.env.OPENROUTER_API_KEY;
  if(!apiKey)return null;
  return new OpenAI({
    apiKey,
    baseURL:'https://openrouter.ai/api/v1',
    defaultHeaders:{'HTTP-Referer':'http://localhost:3001','X-Title':'NEURA English Tutor'}
  });
}

function cleanHistory(history){
  if(!Array.isArray(history))return[];
  return history
    .filter(m=>m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string')
    .slice(-14)
    .map(m=>({role:m.role,content:m.content.slice(0,2000)}));
}

app.get('/api/health',(req,res)=>{
  res.json({ok:true,aiConfigured:Boolean(process.env.OPENROUTER_API_KEY),model:MODEL});
});

app.post('/api/tutor',async(req,res)=>{
  const {message,scenario='free talk',level='A2',history=[],explanationLanguage='it',focus={}}=req.body||{};
  if(!message||typeof message!=='string'||!message.trim()){
    return res.status(400).json({error:'Scrivi o pronuncia una frase in inglese.'});
  }
  const client=getClient();
  if(!client){
    return res.status(503).json({error:'AI non configurata. Aggiungi OPENROUTER_API_KEY nel file .env e riavvia il server.',code:'AI_NOT_CONFIGURED'});
  }

  const role=scenario==='train station'
    ?'L’utente è l’operatore della biglietteria. Tu sei il viaggiatore: fai domande su biglietti, binari, orari, ritardi e itinerari. Non rispondere come operatore.'
    :'Un tutor di inglese cordiale per studenti italiani.';

  const system=[
    'Sei NEURA, '+role+'.',
    'Livello CEFR dello studente: '+level+'. Scenario attuale: '+scenario+'.',
    focus.lesson?'Focus della lezione corrente: '+focus.lesson+'. ':'',
    focus.errors&&focus.errors.length?'Errori frequenti da correggere, se pertinenti: '+focus.errors.join('; ')+'. ':'',
    focus.vocabulary&&focus.vocabulary.length?'Vocabolario recente: '+focus.vocabulary.join(', ')+'. Riprendi una o due di queste espressioni solo se sono naturali. ':'',
    'Leggi l’ultimo messaggio dello studente nel contesto dell’intera conversazione.',
    'Rispondi direttamente e specificamente a ciò che ha detto. Non ignorare la sua risposta.',
    'Aiutalo a comunicare in inglese semplice e naturale, adeguato al suo livello.',
    'Se scrive in italiano, incoraggialo gentilmente a provare in inglese e proponigli una frase di partenza.',
    explanationLanguage==='it'
      ?'Spiega le correzioni in italiano naturale e idiomatico, come un insegnante italiano di inglese. Non tradurre letteralmente.'
      :'Spiega le correzioni in inglese semplice.',
    'Usa questa struttura: 1) mostra la frase inglese corretta; 2) spiega brevemente l’errore; 3) invita lo studente a ripetere o riformulare.',
    'Se la frase è già corretta, falle un breve complimento e fai una domanda di follow-up.',
    'Termina sempre con UNA breve domanda pertinente che continui lo stesso argomento.',
    'Non superare 90 parole.'
  ].filter(Boolean).join('\n');

  try{
    const completion=await client.chat.completions.create({
      model:MODEL,
      temperature:0.7,
      max_tokens:340,
      messages:[
        {role:'system',content:system},
        ...cleanHistory(history),
        {role:'user',content:message.trim().slice(0,2000)}
      ]
    });
    const reply=completion?.choices?.[0]?.message?.content?.trim();
    if(!reply)throw new Error('Empty AI response');
    res.json({reply,model:MODEL});
  }catch(error){
    console.error('Tutor request failed:',error?.message||error);
    const status=error?.status||error?.response?.status||500;
    const msg=status===401?'La chiave OpenRouter non è valida o è scaduta.':status===429?'Hai raggiunto il limite di richieste OpenRouter. Riprova più tardi.':'Impossibile contattare il tutor AI. Controlla la connessione e la configurazione.';
    res.status(status>=400&&status<600?status:500).json({error:msg,code:'AI_REQUEST_FAILED'});
  }
});

app.listen(PORT,()=>console.log('NEURA v2.2 running: http://localhost:'+PORT));
