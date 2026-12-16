# Hollowboat Voice Translator

Upload index.html, styles.css, and script.js to any static HTTPS host, including GitHub Pages. For local testing, run `python -m http.server 8000` in this directory and open http://localhost:8000.

Select a spoken language and an output language independently. Start the microphone or type, then use live translation or press Translate. Play, download, or share the translated WAV. File sharing uses the system share sheet when available and downloads a file otherwise.

Speech recognition depends on browser support and microphone permission. Translation uses the browser’s built-in translator for installed language pairs where available and falls back to the public MyMemory service, which requires Internet access and has usage limits. WAV synthesis uses eSpeak NG in the browser, loaded on demand via a pinned jsDelivr URL. The site requires no server-side application or API keys.
