const MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.5-flash'
];

async function callGemini(model, apiKey, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000); // max 9s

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
      throw new Error(`${model}: ${aiJson.error?.message || aiRes.statusText}`);
    }

    const rawText = aiJson.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error(`${model}: pusta odpowiedź`);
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

    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    );
    if (!oembedRes.ok) {
      return res.status(400).json({ error: 'Nie udało się odczytać tytułu z tego linku' });
    }
    const ytData = await oembedRes.json();
    const trackTitle = ytData.title;
    const channel = ytData.author_name;

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Brak zmiennej GEMINI_API_KEY na Vercel!' });
    }

    const prompt = `
Jesteś światowej klasy producentem muzycznym i nauczycielem. Przygotuj BARDZO SZCZEGÓŁOWĄ, 8-sekcyjną ściągę produkcyjną po polsku dla utworu: "${trackTitle}" (kanał: "${channel}").
Płatne narzędzia użytkownika (uwzględnij je, jeśli lista nie jest pusta; w przeciwnym razie podawaj wyłącznie darmowe zamienniki): ${paidTools.join(', ') || 'brak (tylko darmowe narzędzia)'}.

WAŻNA ZASADA DLA "stepByStep": NIE przepisuj tekstu "ZASTĄP TO..." ani samych nagłówków! W każdym z 6 punktów napisz prawdziwy, łopatologiczny poradnik klik po kliku (3-4 zdania) dla osoby, która pierwszy raz otworzyła DAW — dokładnie gdzie kliknąć, jakie liczby wpisać i w które kratki/nuty kliknąć.

Zwróć WYŁĄCZNIE poprawny obiekt JSON w dokładnie takiej strukturze:
{
  "title": "${trackTitle}",
  "genre": "dokładny podgatunek",
  "bpm": 150,
  "key": "np. Am",
  "chords": "np. Am - F - C - G",
  "totalBars": 128,
  "vibe": "2-3 zdania o klimacie, energii i charakterze brzmienia",
  "tracks": {
    "vocal": "szczegółowy opis wokalu, chopów i efektów",
    "lead": "szczegółowy opis głównego syntha/melodii",
    "chords": "szczegółowy opis padów/pianina/akordów",
    "bass": "szczegółowy opis sub-basu/808/Reese",
    "drums": "szczegółowy opis rytmu, stopy, werbla i hatów",
    "fx": "szczegółowy opis riserów, impactów i atmosfery"
  },
  "arrangement": [
    { "section": "Intro", "bars": "1–16", "length": 16, "energy": "Niska", "whatPlays": "co gra w tej sekcji", "transition": "jak przechodzi dalej" },
    { "section": "Verse 1", "bars": "17–32", "length": 16, "energy": "Średnia", "whatPlays": "...", "transition": "..." },
    { "section": "Build-up 1", "bars": "33–40", "length": 8, "energy": "Rosnąca", "whatPlays": "...", "transition": "..." },
    { "section": "Drop 1", "bars": "41–72", "length": 32, "energy": "Maksymalna", "whatPlays": "...", "transition": "..." },
    { "section": "Break", "bars": "73–88", "length": 16, "energy": "Niska", "whatPlays": "...", "transition": "..." },
    { "section": "Build-up 2", "bars": "89–96", "length": 8, "energy": "Rosnąca", "whatPlays": "...", "transition": "..." },
    { "section": "Drop 2", "bars": "97–120", "length": 24, "energy": "Maksymalna", "whatPlays": "...", "transition": "..." },
    { "section": "Outro", "bars": "121–128", "length": 8, "energy": "Wygasająca", "whatPlays": "...", "transition": "Koniec" }
  ],
  "tools": [
    { "role": "DAW", "name": "nazwa programu", "why": "dlaczego właśnie ten", "tip": "pierwsze ustawienie" },
    { "role": "Syntezator (Lead/Bas)", "name": "...", "why": "...", "tip": "..." },
    { "role": "Pianino / Pady", "name": "...", "why": "...", "tip": "..." },
    { "role": "Perkusja / Sample", "name": "...", "why": "...", "tip": "..." },
    { "role": "EQ & Sidechain", "name": "...", "why": "...", "tip": "..." },
    { "role": "Reverb & Delay", "name": "...", "why": "...", "tip": "..." }
  ],
  "drumPattern": {
    "description": "krótki opis groove'u i swingu",
    "kick": [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    "snare": [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    "hihat": [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0]
  },
  "mixLevels": [
    { "track": "Stopa (Kick)", "db": "-6 dB", "eq": "podbić 60 Hz (+2 dB), wyciąć 300 Hz", "reverb": "0%", "notes": "mono, trzyma fundament" },
    { "track": "Sub-bas / 808", "db": "-8 dB", "eq": "HP 30 Hz, LP 180 Hz", "reverb": "0%", "notes": "sidechain od stopy" },
    { "track": "Werbel / Clap", "db": "-7 dB", "eq": "HP 150 Hz, +2 dB przy 200 Hz", "reverb": "10
    { "track": "Wokal", "db": "-6 dB", "eq": "HP 120 Hz, +2 dB przy 3–5 kHz", "reverb": "20–30%", "notes": "delay 1/8 na końcówkach" },
    { "track": "Lead / Synthy", "db": "-10 dB", "eq": "HP 180 Hz", "reverb": "15–25%", "notes": "lekko szerzej w stereo" },
    { "track": "Akordy / Pady", "db": "-12 dB", "eq": "HP 140 Hz, LP 8 kHz", "reverb": "25–35%", "notes": "tło, nie zagłusza wokalu" }
  ],
  "checklist": [
    "Ostateczny punkt kontroli miksu 1",
    "Ostateczny punkt kontroli miksu 2",
    "Ostateczny punkt kontroli miksu 3",
    "Ostateczny punkt kontroli miksu 4",
    "Ostateczny punkt kontroli miksu 5"
  ],
  "stepByStep": [
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania, jak dla zupełnego początkującego): gdzie kliknąć w DAW na starcie, jak dokładnie wpisać BPM tego utworu, ustawić tonację, utworzyć 6 kolorowych ścieżek i zaznaczyć sekcje.",
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania): jak otworzyć Channel Rack / Step Sequencer, dokładnie w które numery kratek (1-16) kliknąć stopę, werbel i hi-hat oraz jak ułożyć przejście przed dropem.",
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania): jak otworzyć Piano Roll, kliknąć dokładnie nuty akordów tego utworu, a potem skopiować ich najniższe nuty na ścieżkę basu i obniżyć o oktawę.",
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania): jak dodać główny synth/lead i pociąć wokal lub dodać vocal chopy, tak żeby brzmiały w klimacie tego utworu.",
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania): dokładnie jaką wtyczkę EQ/Sidechain/Reverb wrzucić na który kanał i jakie konkretne liczby (Hz, dB, ms, %) ustawić na gałkach.",
    "ZASTĄP TO PRAWDZIWĄ INSTRUKCJĄ (3-4 zdania): co wrzucić na kanał Master, jaką głośność ustawić (Ceiling -1 dB), jak wyeksportować plik WAV/MP3 i na co uważać."
  ]
}
`;

    try {
      const blueprint = await Promise.any(
        MODELS.map((model) => callGemini(model, apiKey, prompt))
      );
      return res.status(200).json(blueprint);
    } catch (aggErr) {
      const reasons = (aggErr.errors || []).map((e) => e.message).join(' | ');
      return res.status(503).json({
        error: 'Błędy modeli: ' + (reasons || aggErr.message)
      });
    }
  } catch (err) {
    return res.status(500).json({ error: 'Błąd serwera: ' + err.message });
  }
}
