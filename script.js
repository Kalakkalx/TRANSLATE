const languages = {
  ar: ['Arabic', 'ar-SA'], bn: ['Bengali', 'bn-BD'], zh: ['Chinese (Mandarin)', 'zh-CN', 'cmn'],
  nl: ['Dutch', 'nl-NL'], en: ['English', 'en-US', 'en-us'], fr: ['French', 'fr-FR'],
  de: ['German', 'de-DE'], el: ['Greek', 'el-GR'], gu: ['Gujarati', 'gu-IN'],
  hi: ['Hindi', 'hi-IN'], id: ['Indonesian', 'id-ID'], it: ['Italian', 'it-IT'],
  ja: ['Japanese', 'ja-JP'], kn: ['Kannada', 'kn-IN'], ko: ['Korean', 'ko-KR'],
  ml: ['Malayalam', 'ml-IN'], mr: ['Marathi', 'mr-IN'], fa: ['Persian', 'fa-IR'],
  pl: ['Polish', 'pl-PL'], pt: ['Portuguese', 'pt-BR'], pa: ['Punjabi', 'pa-IN'],
  ru: ['Russian', 'ru-RU'], es: ['Spanish', 'es-ES'], sv: ['Swedish', 'sv-SE'],
  ta: ['Tamil', 'ta-IN'], te: ['Telugu', 'te-IN'], th: ['Thai', 'th-TH'],
  tr: ['Turkish', 'tr-TR'], uk: ['Ukrainian', 'uk-UA'], ur: ['Urdu', 'ur-PK'],
  vi: ['Vietnamese', 'vi-VN'],
};

const byId = (id) => document.getElementById(id);
const source = byId('source');
const target = byId('target');
const input = byId('input');
const output = byId('output');
const live = byId('live');
const mic = byId('mic');
const play = byId('play');
const download = byId('download');
const share = byId('share');
const audio = byId('audio');
const status = byId('status');
const audioButtons = [play, download, share];
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const engineUrl = 'https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/';
const byteLength = new TextEncoder();
const translators = new Map();

let recognition;
let timer;
let request;
let audioTask;
let audioUrl;

for (const [code, [label]] of Object.entries(languages)) {
  source.add(new Option(label, code));
  target.add(new Option(label, code));
}
source.value = 'ta';
target.value = 'es';
mic.disabled = !Recognition;
if (!Recognition) mic.title = 'This browser supports typed input only.';

function resetOutput() {
  output.value = '';
  audioButtons.forEach((button) => { button.disabled = true; });
  audio.pause();
  audio.removeAttribute('src');
  audio.hidden = true;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = undefined;
  audioTask = undefined;
}

async function translateOnline(text, from, to, signal) {
  // MyMemory accepts a maximum of 500 UTF-8 bytes per request.
  const chunks = [];
  let chunk = '';
  for (const token of text.match(/\S+\s*|\s+/gu) || []) {
    if (byteLength.encode(chunk + token).length > 500 && chunk) {
      chunks.push(chunk.trim());
      chunk = '';
    }
    for (const character of token) {
      if (byteLength.encode(chunk + character).length > 500) {
        chunks.push(chunk.trim());
        chunk = '';
      }
      chunk += character;
    }
  }
  if (chunk.trim()) chunks.push(chunk.trim());

  const translated = [];
  for (const part of chunks.filter(Boolean)) {
    const query = new URLSearchParams({ q: part, langpair: `${from}|${to}` });
    const response = await fetch(`https://api.mymemory.translated.net/get?${query}`, { signal });
    if (!response.ok) throw new Error('Translation service is unavailable.');
    const result = await response.json();
    if (String(result.responseStatus) !== '200' || !result.responseData?.translatedText) {
      throw new Error(result.responseDetails || 'Translation is unavailable for this language pair.');
    }
    const decoder = document.createElement('textarea');
    decoder.innerHTML = result.responseData.translatedText;
    translated.push(decoder.value);
  }
  return translated.join(' ');
}

async function runTranslation(text, from, to, signal) {
  if (from === to) return text;
  const options = { sourceLanguage: from, targetLanguage: to };
  try {
    if (await globalThis.Translator?.availability(options) === 'available') {
      const key = `${from}:${to}`;
      if (!translators.has(key)) translators.set(key, globalThis.Translator.create(options));
      return await (await translators.get(key)).translate(text, { signal });
    }
  } catch {
    if (signal.aborted) return '';
  }
  return translateOnline(text, from, to, signal);
}

async function translate() {
  clearTimeout(timer);
  request?.abort();
  const current = new AbortController();
  request = current;
  resetOutput();
  const text = input.value.trim();
  if (!text) {
    status.textContent = 'Enter text or start speaking.';
    return;
  }
  const from = source.value;
  const to = target.value;
  output.lang = languages[to][1];
  status.textContent = 'Translating…';
  try {
    const translated = await runTranslation(text, from, to, current.signal);
    if (current.signal.aborted) return;
    output.value = translated;
    audioButtons.forEach((button) => { button.disabled = !translated; });
    status.textContent = recognition ? 'Listening · Translation updated' : 'Translation ready';
  } catch (error) {
    if (!current.signal.aborted) status.textContent = error.message;
  }
}

function scheduleTranslation() {
  request?.abort();
  clearTimeout(timer);
  resetOutput();
  status.textContent = recognition ? 'Listening…' : 'Ready';
  if (live.checked && input.value.trim()) timer = setTimeout(translate, 750);
}

function stopListening() {
  recognition?.stop();
}

mic.addEventListener('click', () => {
  if (recognition) {
    stopListening();
    return;
  }
  const session = new Recognition();
  session.lang = languages[source.value][1];
  session.continuous = true;
  session.interimResults = true;
  const prefix = input.value.trim();
  let finalText = prefix;
  let hadError = false;

  session.onresult = ({ results, resultIndex }) => {
    let interim = '';
    for (let index = resultIndex; index < results.length; index += 1) {
      const text = results[index][0].transcript.trim();
      if (results[index].isFinal) finalText = [finalText, text].filter(Boolean).join(' ');
    }
    for (const result of Array.from(results)) {
      if (!result.isFinal) interim += ` ${result[0].transcript.trim()}`;
    }
    const visibleText = (finalText + interim).trim().slice(0, input.maxLength);
    if (visibleText !== input.value) {
      input.value = visibleText;
      scheduleTranslation();
    }
  };
  session.onerror = ({ error }) => {
    hadError = true;
    status.textContent = error === 'not-allowed'
      ? 'Allow microphone access or type your text.'
      : `Microphone: ${error}. You can retry or type your text.`;
  };
  session.onend = () => {
    recognition = undefined;
    mic.textContent = 'Start listening';
    mic.setAttribute('aria-pressed', 'false');
    source.disabled = false;
    input.readOnly = false;
    if (!hadError) {
      input.value = finalText.slice(0, input.maxLength);
      scheduleTranslation();
    }
  };
  try {
    session.start();
    recognition = session;
    audio.pause();
    status.textContent = 'Listening…';
    mic.textContent = 'Stop listening';
    mic.setAttribute('aria-pressed', 'true');
    source.disabled = true;
    input.readOnly = true;
  } catch {
    status.textContent = 'Could not start the microphone.';
  }
});

input.addEventListener('input', scheduleTranslation);
source.addEventListener('change', scheduleTranslation);
target.addEventListener('change', scheduleTranslation);
live.addEventListener('change', () => {
  if (live.checked) scheduleTranslation();
  else clearTimeout(timer);
});
byId('translate').addEventListener('click', translate);

async function synthesize(text, language) {
  const { default: createEngine } = await import(`${engineUrl}espeak-ng.js`);
  const voice = languages[language][2] || language;
  const engine = await createEngine({
    arguments: ['-v', voice, '-b', '1', '-f', '/input.txt', '-w', '/output.wav'],
    preRun: [(module) => module.FS.writeFile('/input.txt', text)],
  });
  const wave = engine.FS.readFile('/output.wav');
  return new File([wave], `hollowboat-${language}.wav`, { type: 'audio/wav' });
}

function save(file) {
  const link = document.createElement('a');
  link.href = audioUrl;
  link.download = file.name;
  link.click();
}

function audioAction(action) {
  return async () => {
    if (!output.value) return;
    audioButtons.forEach((button) => { button.disabled = true; });
    status.textContent = 'Preparing audio…';
    const task = audioTask ??= synthesize(output.value, target.value);
    try {
      const file = await task;
      if (audioTask !== task) return;
      audioUrl ??= URL.createObjectURL(file);
      if (audio.getAttribute('src') !== audioUrl) audio.src = audioUrl;
      audio.hidden = false;
      status.textContent = 'Audio ready';
      await action(file);
    } catch (error) {
      if (audioTask !== task) return;
      if (error.name !== 'AbortError') {
        audioTask = undefined;
        status.textContent = 'Could not complete the audio action. Try again.';
      }
    } finally {
      if (audioTask === task || (audioTask === undefined && output.value)) {
        audioButtons.forEach((button) => { button.disabled = false; });
      }
    }
  };
}

play.addEventListener('click', audioAction(async () => {
  try {
    await audio.play();
  } catch {
    status.textContent = 'Press play on the audio player.';
  }
}));
download.addEventListener('click', audioAction(save));
share.addEventListener('click', audioAction(async (file) => {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Hollowboat translation' });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  save(file);
  status.textContent = 'Audio downloaded. Attach the WAV file in your messaging app.';
}));
