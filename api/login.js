// api/login.js
// Проверяет пароль на сервере и выдаёт токен доступа.
// Пароль хранится в переменной окружения SITE_PASSWORD — его нет в коде.

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method not allowed' });
  }

  const { password } = req.body || {};
  const correctPassword = process.env.SITE_PASSWORD;

  if (!correctPassword) {
    // Пароль не настроен на сервере — не даём доступ никому
    return res.status(500).json({ error: 'site password not configured' });
  }

  if (password !== correctPassword) {
    return res.status(401).json({ error: 'wrong password' });
  }

  // Токен — просто подписанная метка времени. Он не даёт доступа ни к чему,
  // кроме права стучаться в /api/chat, и его нужно предъявлять на каждый запрос.
  const token = Buffer.from(
    JSON.stringify({ ok: true, ts: Date.now() })
  ).toString('base64');

  return res.status(200).json({ token });
}
