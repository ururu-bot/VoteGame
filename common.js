/* VoteGame 共通: ntfy.sh を使った簡易 pub/sub クライアントとユーティリティ */

const NTFY_SERVER = 'https://ntfy.sh';
const TOPIC_PREFIX = 'vgq26x-';

function topicOf(room) {
  return TOPIC_PREFIX + String(room).trim().toLowerCase();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/* ルームコード生成(紛らわしい文字 0/O/1/I/L を除外) */
function genRoomCode(len = 6) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (let i = 0; i < len; i++) s += chars[buf[i] % chars.length];
  return s;
}

function genClientId() {
  const buf = new Uint32Array(2);
  crypto.getRandomValues(buf);
  return buf[0].toString(36) + buf[1].toString(36);
}

/* メッセージ送信(429 や一時的なエラーはバックオフ付きで再試行) */
async function publish(room, obj, retries = 4) {
  const body = JSON.stringify(obj);
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(`${NTFY_SERVER}/${topicOf(room)}`, {
        method: 'POST',
        body,
      });
      if (res.ok) return true;
      if (res.status === 429 || res.status >= 500) {
        await sleep(1200 * (i + 1) + Math.random() * 800);
        continue;
      }
      return false;
    } catch (e) {
      await sleep(800 * (i + 1));
    }
  }
  return false;
}

/*
 * 購読: キャッシュ済みメッセージを最初から再生したうえでライブ受信する。
 * EventSource は自動再接続するため、メッセージ id で重複排除する。
 * onMsg(obj) には JSON パース済みのアプリメッセージだけが渡る(時系列順)。
 * onStatus('open'|'error') は接続インジケータ用。
 */
function subscribe(room, onMsg, onStatus) {
  const seen = new Set();
  const url = `${NTFY_SERVER}/${topicOf(room)}/sse?since=all`;
  const es = new EventSource(url);

  function handle(raw) {
    let env;
    try {
      env = JSON.parse(raw);
    } catch (e) {
      return;
    }
    if (env.event && env.event !== 'message') return;
    if (!env.message || seen.has(env.id)) return;
    seen.add(env.id);
    let obj;
    try {
      obj = JSON.parse(env.message);
    } catch (e) {
      return;
    }
    if (obj && typeof obj === 'object') onMsg(obj, env);
  }

  es.onmessage = (e) => handle(e.data);
  es.addEventListener('open', () => onStatus && onStatus('open'));
  es.onopen = () => onStatus && onStatus('open');
  es.onerror = () => onStatus && onStatus('error');
  return es;
}

/* 接続インジケータ(右上の点)を更新 */
function setConnDot(status) {
  const el = document.getElementById('conn-dot');
  if (!el) return;
  el.classList.toggle('ok', status === 'open');
  el.classList.toggle('ng', status !== 'open');
  el.title = status === 'open' ? '接続中' : '再接続中…';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

const DEFAULT_MODELS = ['ChatGPT (GPT-4o)', 'Gemini (Imagen)', 'Midjourney', 'Stable Diffusion'];
const N_QUESTIONS = 4;
const CHOICE_COLORS = ['#ff5e7e', '#ffb547', '#39c5bb', '#7aa2ff'];
