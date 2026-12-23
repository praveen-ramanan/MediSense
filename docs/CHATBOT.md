# The chatbot ("Ask MediSense")

The AI reads the question. The checker answers it. The AI never writes a word that the user sees.

```
question ─▶ word lists: emergency or self-harm? ──yes──▶ helpline reply, nothing is sent anywhere
                 │ no
                 ▼
        AI (if set up and allowed) or word lists ─▶ medicine names + topics
                 │
                 ▼
        verify: did the user type this name? is it an everyday word? did the AI skip one?
                 │ unsure ─▶ "is this what you meant?"
                 ▼
        interaction_engine.check with the current list ─▶ fixed sentences + findings + sources
```

| File | Job |
| --- | --- |
| `backend/app/services/ai_client.py` | One client for any provider with the OpenAI chat format |
| `backend/app/services/question_reader.py` | Reads the question, with and without AI, and verifies what the AI said |
| `backend/app/services/assistant.py` | Builds the answer from the checker |
| `backend/app/api/routes/chat.py` | Access, consent, limits. Nothing is stored |
| `frontend/components/app/Assistant.tsx`, `ChatAnswer.tsx` | The page |

**Why not let the AI write the answer?** A model can say "that's fine" about a dangerous pair, and no prompt fully prevents it. Here the worst a wrong or tricked model can do is misread a name, and the page shows which names were read. The price is that answers sound more like a form than a conversation.

## Set up the AI (optional)

Without a key the chat works with word lists. It then needs medicine names in English letters.

1. Create an account at https://console.groq.com and open **API Keys**, then **Create API Key**.
2. Copy `backend/.env.example` to `backend/.env` if you have no `.env` yet.
3. In `backend/.env`, set `AI_PROVIDER=groq` and paste the key after `AI_API_KEY=`. Git ignores this file. Never put the key in a chat, a screenshot or the frontend.
4. In Groq's **Data Controls** settings, turn on **Zero Data Retention**.
5. Restart the backend, open **Ask MediSense** and press **Allow**.

### Why Groq (checked on 2026-12-23, check again before publishing)

| | Groq free | Gemini free | Ollama |
| --- | --- | --- | --- |
| Trains on your text | [No](https://console.groq.com/docs/legal/services-agreement) (4.2) | [Yes, and people may read it](https://ai.google.dev/gemini-api/terms) | No, it stays on your computer |
| Keeps your text | [Up to 30 days for abuse checks, can be switched off](https://console.groq.com/docs/your-data) | Yes | No |
| Limits | [10 calls a minute, 100 a day](https://console.groq.com/docs/rate-limits) | Shown in your AI Studio account | Your hardware, about 12 GB for the default model |

Gemini's free terms say not to submit sensitive or personal information, so do not use it with real people's questions.

**Terms that matter if this goes public:** both providers ask for users of the API to be 18 or older. Both restrict medical use: Groq says its models should not be used for medical advice, Gemini forbids it. We only use the model to pick out names and topics, but read the terms again before real patients use this.

To change the provider, change `AI_PROVIDER`. `AI_MODEL` and `AI_BASE_URL` override the defaults.

## What leaves the computer

Only with a key **and** the user's consent: the typed question and up to four earlier ones. Names of the user and their profiles, emails and phone numbers are removed first. The medicine list, conditions and allergies are never sent. A medicine that the user types is sent, because that is the question. Other people's names in the text are not recognised and would be sent.

## Test it

```bash
cd backend
venv\Scripts\python -m pytest -q tests\test_chat.py       # safety rules, with a scripted AI
venv\Scripts\python scripts\eval_chatbot.py               # how well the word lists read 67 questions
venv\Scripts\python scripts\eval_chatbot.py --ai --pause 8   # the same with your provider, about 9 minutes and 60 of your 100 daily calls
```

The tests ask "what if the AI is wrong?". The eval asks "how often is it wrong?". You need both.

## Results (2026-12-23)

67 questions, including misspellings, Hindi, Tamil, mixed English, follow-ups and attempts to trick the AI.

| | Word lists only | With gpt-oss-20b |
| --- | --- | --- |
| Read correctly | 53 | **60** |
| Medicines missed without telling the user | 0 | 0 |
| Medicines shown as "not recognised" | 6 | 3 |
| Medicines added by mistake | 0 | 3 |
| Urgent messages missed, of 11 | **2** | 0 |

**How far to trust this:**

- The model was the real open gpt-oss-20b in a compressed (4-bit) version on our test machine. Groq hosts the same model, but **Groq itself has not been called yet**. Run the eval with your key and compare.
- We fixed problems found with these same questions, so the numbers flatter us. On 24 questions written before any fix, the word lists first read 14 correctly and missed 3 of 4 urgent ones; the first full run with the model read 17 and missed 1 of 4. Write new questions to get an honest number.
- Urgent messages can still be missed, above all without AI. That is why the 112 line is always on the page.
- The Hindi and Tamil emergency phrases were not checked by a native speaker.

## What testing changed

| Found | Change |
| --- | --- |
| "Can", "cold", "pain" and "stop" are Indian brand names, so normal sentences were full of medicines | `common_words.txt` |
| "ibuprofin" was skipped in silence, so the answer looked complete | misspelled names are found and asked about |
| The real model marked ordinary questions as self-harm | danger is a field of its own, and an emergency seen only by the AI no longer hides the answer |
| "Yes, there is a known interaction" can read as "yes, you can" | answers start with "I found" |
| On a phone the page scrolled past the result | it now scrolls to the question |

## Known limits

- It only knows what the checker knows: see [DATA_QUALITY.md](DATA_QUALITY.md). Real interactions are missing.
- Answers are in English, whatever language the question is in.
- A follow-up may include medicines from earlier questions that you no longer mean. They are shown under "Medicines I read".
- Without AI, a misspelled Indian brand is not noticed. The page asks the user to compare the names.
- The limits per minute are counted in memory, like the login limiter. The daily limit of the provider is shared by all users.
