# K&K Fade Lounge website + chat assistant

Static site (no backend, no database, no API keys). Deploys on Vercel as plain files.

## The chat assistant
A "virtual receptionist" widget (bottom-right) that runs entirely in the browser.
It is **rule-based, not an AI model**: it understands typos and different phrasings, remembers the
conversation (follow-ups, booking flow), shows a typing indicator and streams answers word by word.

- **All facts come from `data/salon.json`.** If a field there is blank (address, opening hours,
  cancellation policy, payment, parking, kids, discounts...), the bot says it doesn't know and shows a
  tap-to-call button instead of guessing.
- **It never says an appointment is booked.** It collects service / barber / preferred time, then sends the
  customer to Booksy or the phone number.
- Always labelled as a virtual assistant, never a human.

### Updating what the bot knows
Edit `data/salon.json`, commit and push (Vercel redeploys in under a minute):

| Field | What it does |
| --- | --- |
| `name`, `phone`, `email`, `address`, `locationNote` | Contact and location answers |
| `bookingUrl`, `instagramUrl` | Booking and Instagram buttons |
| `hours` (+ `hoursNote`, `timezone`) | Hours answers and the green "open now" dot. Use 24h `"10:00"`; set `closed: true` for days off. Leave blank if unknown and the bot won't claim anything. |
| `policies.*` | Walk-ins, cancellation, late arrival, payment, parking, kids, discounts |
| `promotions` | Promotions / packages text |
| `services[]` | `name`, `price`, `duration`: add or remove freely; prices, durations and the booking flow update |
| `barbers[]`, `gallery[]` | Barber answers and fade styles shown in the gallery |
| `training` | Barber Academy answers (keep in sync with `training.html`) |
| `faqs[]` | Extra Q&A: `q`, `a`, and `keywords` (space-separated words that should trigger it) |
| `welcomeMessage`, `suggestions[]` | Opening message and quick-reply buttons (`enabled: false` hides one) |
| `chatEnabled` | `false` hides the widget |

Keep the site's own text in `index.html` in sync (the bot and the page are separate).

### Run / test locally
```bash
python3 -m http.server 4173      # then open http://localhost:4173
node scripts/test-bot.cjs        # checks ~50 conversation flows against data/salon.json
```

## Files
- `index.html`, `assets/styles.css`, `assets/main.js`: the website
- `assets/chatbot.js` / `assets/chatbot.css`: widget UI
- `assets/bot-engine.js`: understanding + answers
- `data/salon.json`: the salon's information (source of truth)

## Deploy
Push to GitHub; Vercel (static) serves the repo root. `vercel.json` sets security and cache headers.

## Limits of the no-backend approach
No conversation logs, no live website scraping and no admin login (edit the JSON instead), and the bot
can't answer questions it has no data for; it hands those to the phone number. A real AI model would need a
small server-side relay to keep an API key private; that can be added later without changing the widget UI.
