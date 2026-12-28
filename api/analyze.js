const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.0-flash',
  'gemini-2.0-flash'
];

async function callGemini(model, apiKey, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500); // max 4.5 sekundy na model!

  try {
    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );

    const aiJson = await aiRes.json();
    if (!aiRes.ok || aiJson.error) {
      throw new Error(aiJson.error?.message || aiRes.statusText);
    }

    const rawText = aiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Pusta odpowiedź z modelu ' + model);
    }

    const cleaned = rawText.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned);
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Użyj metody POST' });
  }

  try {
    const { url, paidTools = [] } = req.body;
    if (!url || !url.includes('youtu')) {
      return res.status(400).json({ error: 'Podaj poprawny link do YouTube' });
    }

    // 1. Pobieramy prawdziwy tytuł i kanał z YouTube
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    );
    if (!oembedRes.ok) {
      return res.status(400).json({ error: 'Nie udało się odczytać tytułu z tego linku' });
    }
    const ytData = await oembedRes.json();
    const trackTitle = ytData.title;
    const channel = ytData.author_name;

    // 2. Sprawdzamy klucz API
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Brak zmiennej GEMINI_API_KEY na Vercel!' });
    }

    const prompt = `
Jesteś producentem muzycznym. Przeanalizuj utwór: "${trackTitle}" (kanał: "${channel}").
Użytkownik posiada te płatne narzędzia (uwzględnij je, jeśli lista nie jest pusta): ${paidTools.join(', ') || 'brak (użyj wyłącznie darmowych)'}.

Zwróć WYŁĄCZNIE poprawny obiekt JSON w dokładnie takiej strukturze:
{
  "title": "${trackTitle}",
  "genre": "np. Liquid DnB / Trap / UK Drill / House",
  "bpm": 174,
  "key": "np. F#m",
  "chords": "np. F#m - D - A - E",
  "totalBars": 144,
  "tracks": {
    "vocal": "krótki opis roli wokalu / chopów",
    "lead": "krótki opis głównego syntha / brassów / melodii",
    "chords": "krótki opis pianina / padów / akordów",
    "bass": "krótki opis sub-basu / 808 / Reese",
    "drums": "krótki opis rytmu i schematu stopy/werbla",
    "fx": "krótki opis riserów, downlifterów i atmosfery"
  },
  "stepByStep": [
    "Krok 1 (gdzie kliknąć, jakie BPM i tonacja)",
    "Krok 2 (ułożenie bębnów i głównej pętli)",
    "Krok 3 (akordy i bas)",
    "Krok 4 (EQ, Sidechain i Send Reverb z dokładnymi wartościami gałek)"
  ]
}
`;

    // 3. Próbujemy modele po kolei (max 4.5s na każdy)
    let lastError = null;
    for (const model of MODELS) {
      try {
        const blueprint = await callGemini(model, apiKey, prompt);
        return res.status(200).json(blueprint);
      } catch (err) {
        lastError = err;
      }
    }

    return res.status(503).json({
      error: 'Serwery AI chwilowo nie odpowiadają (przeciążenie). Spróbuj za chwilę. (' + (lastError?.message || 'timeout') + ')'
    });
  } catch (err) {
    return res.status(500).json({ error: 'Błąd serwera: ' + err.message });
  }
}
