// api/chat.js
// Единственное место во всём проекте, где используется API-ключ.
// Ключ лежит в переменной окружения TOOKEN_API_KEY на Vercel — его нет в коде,
// его нет в GitHub, браузер его никогда не видит.

// Дефолтный лимит тела запроса на Vercel — 4.5mb, поднимаем под base64-фото.
export const config = {
  api: {
    bodyParser: { sizeLimit: '10mb' },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method not allowed' });
  }

  // Проверяем токен доступа, который клиент получил после ввода пароля
  // (см. api/login.js). Без валидного токена — запрос не проходит дальше.
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace('Bearer ', '');

  if (!isValidToken(token)) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages required' });
  }

  const apiKey = process.env.TOOKEN_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'api key not configured on server' });
  }

  try {
    const upstream = await fetch('https://tooken.club/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.TOOKEN_MODEL || 'gpt-5.6-sol',
        stream: true,
        messages,
      }),
    });

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => '');
      return res
        .status(upstream.status || 502)
        .json({ error: 'upstream error', detail: errText.slice(0, 300) });
    }

    // Стримим ответ клиенту как есть (Server-Sent Events формат),
    // клиент сам разбирает чанки.
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const reader = upstream.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  } catch (err) {
    return res.status(500).json({ error: 'proxy failed', detail: String(err) });
  }
}

// Токен из api/login.js — base64 от { ok, ts }. Проверяем, что он валиден
// и не старше 12 часов, чтобы пароль всё-таки надо было вводить заново.
function isValidToken(token) {
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
    if (!decoded.ok || !decoded.ts) return false;
    const twelveHours = 12 * 60 * 60 * 1000;
    return Date.now() - decoded.ts < twelveHours;
  } catch {
    return false;
  }
}
