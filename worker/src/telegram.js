const TELEGRAM = 'https://api.telegram.org';
const MAX_TEXT = 4000;

export const ownerId = (env) => String(env.OWNER_ID || '');
export const botReady = (env) => !!(env.BOT_TOKEN && ownerId(env));
export const isOwner = (env, sender) => botReady(env) && String(sender?.id ?? '') === ownerId(env);

export function tg(env, method, body) {
  const init = { method: 'POST' };
  if (body instanceof FormData) init.body = body;
  else {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const base = String(env.TELEGRAM_API || TELEGRAM).replace(/\/$/, '');
  return fetch(`${base}/bot${env.BOT_TOKEN}/${method}`, init);
}

const clip = (text) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);

function message(env, text, keyboard) {
  return {
    chat_id: ownerId(env),
    text: clip(text),
    link_preview_options: { is_disabled: true },
    ...(keyboard ? { reply_markup: keyboard } : {}),
  };
}

export const sendToOwner = (env, text, keyboard) => tg(env, 'sendMessage', message(env, text, keyboard));

export const editOwnerMessage = (env, messageId, text, keyboard) => tg(env, 'editMessageText', { ...message(env, text, keyboard), message_id: messageId });

export const answerButton = (env, callbackId, text = '') => tg(env, 'answerCallbackQuery', { callback_query_id: callbackId, text });

export function sendPhotoToOwner(env, png, caption) {
  const form = new FormData();
  form.append('chat_id', ownerId(env));
  form.append('caption', caption.slice(0, 1024));
  form.append('photo', new Blob([png], { type: 'image/png' }), 'drawing.png');
  return tg(env, 'sendPhoto', form);
}
