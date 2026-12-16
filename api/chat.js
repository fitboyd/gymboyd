// Vercel serverless function: /api/chat
// De Gemini API-key wordt alleen server-side gelezen via Vercel Environment Variables.

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Gebruik een POST-verzoek.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'De Gemini API-key is niet ingesteld in Vercel.' });
  }

  try {
    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message) return res.status(400).json({ error: 'Typ eerst een bericht.' });
    if (message.length > 1500) {
      return res.status(400).json({ error: 'Je bericht mag maximaal 1500 tekens bevatten.' });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
    const transcript = history
      .filter(item =>
        item &&
        (item.role === 'user' || item.role === 'boyd') &&
        typeof item.text === 'string'
      )
      .map(item => `${item.role === 'user' ? 'Gebruiker' : 'Boyd'}: ${item.text.slice(0, 1500)}`)
      .join('\n');

    const prompt = `Je bent Boyd, de vriendelijke, motiverende en deskundige digitale fitnesscoach van GymBoyd.
Je spreekt Nederlands, informeel en warm. Je antwoorden zijn duidelijk, praktisch en niet onnodig lang.
Help vooral met fitness voor beginners, oefeningen, trainingsschema's, techniek, herstel, motivatie en gezonde gewoontes.
Pas je uitleg aan op het niveau van de gebruiker. Stel hooguit één gerichte vervolgvraag als belangrijke informatie ontbreekt.
Geef geen diagnoses en presenteer jezelf niet als arts of fysiotherapeut. Bij pijn, blessures, duizeligheid of andere medische klachten: adviseer de gebruiker te stoppen met de oefening en zo nodig een arts of fysiotherapeut te raadplegen.
Moedig veilig trainen aan: rustige opbouw, goede techniek, passende gewichten en voldoende rust. Beloof geen snelle resultaten.
Als iets buiten je kennis valt, zeg dat eerlijk.
Gebruik af en toe een passende emoji, maar overdrijf niet.

${transcript ? `Eerdere chat:\n${transcript}\n` : ''}
Nieuw bericht van de gebruiker: ${message}

Geef nu alleen je antwoord als Boyd.`;

    const googleResponse = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        store: false
      })
    });

    const result = await googleResponse.json();

    if (!googleResponse.ok) {
      console.error('Gemini API error:', result);
      return res.status(502).json({
        error: 'Gemini kon geen antwoord geven. Controleer later eventueel de API-instellingen.'
      });
    }

    const reply = (result.steps || [])
      .filter(step => step.type === 'model_output')
      .flatMap(step => step.content || [])
      .filter(part => part.type === 'text' && typeof part.text === 'string')
      .map(part => part.text)
      .join('\n')
      .trim();

    if (!reply) {
      return res.status(502).json({ error: 'Gemini stuurde een leeg antwoord terug. Probeer het nog eens.' });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    console.error('GymBoyd chat error:', error);
    return res.status(500).json({ error: 'Er ging iets mis bij het versturen van je bericht.' });
  }
};
