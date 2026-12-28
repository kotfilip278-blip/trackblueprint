const MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash'
];

async function callGemini(model, apiKey, prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 300000); // max 5 minut (300 000 ms)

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
    "chords": "szcz
