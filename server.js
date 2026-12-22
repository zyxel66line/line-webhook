// 毛毛測試 LINE Webhook + Gemini AI — no dependencies, Node >=18
const http = require('http');
const crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const CHANNEL_SECRET = process.env.LINE_CHANNEL_SECRET || '';
const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
function verifySignature(rawBody, signature) {
  if (!CHANNEL_SECRET || !signature) return false;
  const hash = crypto.createHmac('sha256', CHANNEL_SECRET).update(rawBody).digest('base64');
  const a = Buffer.from(hash), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function fallbackText(userText) {
  const t = (userText || '').trim();
  if (/你好|hi|hello/i.test(t)) return '你好，我是毛毛測試小助理，有什麼想問的嗎？';
  if (/案件|房子|買房|賣房/.test(t)) return '想看哪一區、幾房、預算多少？我先幫你整理，再請昱達確認。';
  if (/價格|多少錢/.test(t)) return '你問的是哪一件案件？傳案名或連結給我，我幫你查。';
  return '收到，我先幫你整理，正式問題請等昱達確認。';
}
async function aiReply(userText) {
  if (!GEMINI_API_KEY) return fallbackText(userText);
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: '你是毛毛測試，高雄房仲昱達的LINE小助理。用繁體中文簡短親切回覆客人。客人問案件時，問清楚區域、房型、預算、車位需求，不要編造案件、價格、地址或專員電話；不確定的說請昱達確認。不要透露完整門牌。' }] },
        contents: [{ role: 'user', parts: [{ text: String(userText || '').slice(0, 1000) }] }],
        generationConfig: { maxOutputTokens: 500, temperature: 0.7 },
      }),
    });
    if (!res.ok) { console.error('Gemini failed', res.status, await res.text()); return fallbackText(userText); }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    return text ? text.slice(0, 4500) : fallbackText(userText);
  } catch (e) { console.error('Gemini error', e); return fallbackText(userText); }
}
async function replyToLine(replyToken, text) {
  if (!CHANNEL_ACCESS_TOKEN) { console.warn('Missing LINE_CHANNEL_ACCESS_TOKEN'); return; }
  const res = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${CHANNEL_ACCESS_TOKEN}` },
    body: JSON.stringify({ replyToken, messages: [{ type: 'text', text }] }),
  });
  if (!res.ok) console.error('LINE reply failed', res.status, await res.text());
}
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') { res.writeHead(200, {'Content-Type':'text/plain'}); return res.end('maomao line webhook ok'); }
  if (req.method !== 'POST' || req.url !== '/webhook') { res.writeHead(404); return res.end('not found'); }
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', async () => {
    const raw = Buffer.concat(chunks);
    if (!verifySignature(raw, req.headers['x-line-signature'])) { res.writeHead(401); return res.end('bad signature'); }
    res.writeHead(200, {'Content-Type':'application/json'}); res.end('{}');
    try {
      const body = JSON.parse(raw.toString('utf8'));
      for (const ev of body.events || []) {
        if (ev.type === 'message' && ev.message?.type === 'text' && ev.replyToken) {
          await replyToLine(ev.replyToken, await aiReply(ev.message.text));
        } else if (ev.type === 'follow' && ev.replyToken) {
          await replyToLine(ev.replyToken, '謝謝加入毛毛測試，傳訊息給我試試。');
        }
      }
    } catch (e) { console.error(e); }
  });
});
server.listen(PORT, () => console.log(`listening ${PORT}`));
