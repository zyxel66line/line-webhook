// 毛毛測試 LINE Webhook — no dependencies, Node >=18
const http = require('http');
const crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const CHANNEL_SECRET = process.env.LINE_CHANNEL_SECRET || '';
const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN || '';
function verifySignature(rawBody, signature) {
  if (!CHANNEL_SECRET || !signature) return false;
  const hash = crypto.createHmac('sha256', CHANNEL_SECRET).update(rawBody).digest('base64');
  const a = Buffer.from(hash), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function replyText(userText) {
  const t = (userText || '').trim();
  if (/你好|hi|hello/i.test(t)) return '你好，我是毛毛測試小助理，有什麼想問的嗎？';
  if (/案件|房子|買房|賣房/.test(t)) return '想看哪一區、幾房、預算多少？我先幫你整理，再請昱達確認。';
  if (/價格|多少錢/.test(t)) return '你問的是哪一件案件？傳案名或連結給我，我幫你查。';
  return `收到：「${t.slice(0, 100)}」\n我是毛毛測試，目前先回覆測試訊息，正式問題請等昱達確認。`;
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
          await replyToLine(ev.replyToken, replyText(ev.message.text));
        } else if (ev.type === 'follow' && ev.replyToken) {
          await replyToLine(ev.replyToken, '謝謝加入毛毛測試，傳訊息給我試試。');
        }
      }
    } catch (e) { console.error(e); }
  });
});
server.listen(PORT, () => console.log(`listening ${PORT}`));
