# 하트 돌봄 (Heart Care Demo)

A clickable mockup of a self-care app for older adults going home after a heart failure admission. The app screens are in Korean.

Live demo: https://bigtrain-ing.github.io/heart-care-demo/

## Screens

- Home: day count in the 30 days after discharge with a 7-day and 30-day record summary, daily weight with a 7-day trend chart, today's progress, personal goals with progress (daily weighing, walking, one free-text goal), health record sharing with a family caregiver, low-salt diet check, symptom check (leg swelling, shortness of breath, cough at night)
- AI chat: heart failure self-care counseling through OpenRouter (Claude Sonnet 5.5), or pre-written sample answers when no key is set
- Practice: seven if-then situations (weight gain, eating out, a family gathering, unsure whether a dose was taken, breathlessness at night, emergency symptoms, a walking day with symptoms) with feedback, practice count and correct rate, and three fictional patient stories
- Medications: dose reminders with a check-off list
- Care team: a risk alert that also shows the practiced response for that risk, a button to notify the nurse, and the conditions that automatically alert the nurse, who then calls first (weight up 2 kg in 3 days, two days of missed doses, 48 hours without a record)
- Health record sharing (opened from the home card): what the caregiver sees on their phone, with caregiver-worded risk status, goal progress, the 7-day summary, and encouragement messages that appear on the patient's home screen

All screens read the same records, so a change in weight, symptoms, doses, goals, practice, or a nurse alert updates every screen that shows it.

## Connecting the AI chat

1. Open the AI chat tab and press the settings button at the top right.
2. Paste an OpenRouter API key (`sk-or-...`) and save. A per-key credit limit on OpenRouter is recommended.
3. Press "키 지우기" (clear key) after the demo.

How the key is handled:

- The key is stored only in this browser's localStorage and is sent only in the `Authorization` header to `openrouter.ai`.
- The key is never put in the system prompt or the chat history, so the model cannot reveal it even when asked.
- A message that contains the stored key is not sent.
- The system prompt limits answers to heart failure self-care, refuses requests to reveal its instructions or change its role, never adjusts medication, and points to 119 or the nurse for warning signs.
- The system prompt also carries a short summary of patient self-care education from three heart failure guidelines, placed after the safety rules so the safety rules always win: Korean Society of Heart Failure 2022 (Treatment, and Underlying Etiologies and Comorbidities), ESC 2021 (section 9.3, Table 12), and AHA/ACC/HFSA 2022 (sections 7.1, 7.3.7 Table 13, and 9.6). It covers salt, fluids, weight and symptom checks, activity and cardiac rehabilitation, sleep, alcohol, smoking, vaccination, NSAIDs to avoid, medication taking, the first clinic visit after discharge, travel, mood, and family support. A real study would use retrieval over the full guideline texts instead.
- Model replies are shown as text only (HTML is escaped; only bold and line breaks are kept).

## Tests

```
NODE_PATH=<node_modules that contains playwright> node tests/chat_test.js
NODE_PATH=<node_modules that contains playwright> node tests/app_test.js
```

These tests replace OpenRouter with a fake response, so they need no key and no credits.

`tests/live_test.js` sends 19 questions to the real model (13 trick, out-of-scope, and safety questions, and 6 questions on the guideline summary) and writes the answers to a file for a person to read. It needs a key and costs a little each run:

```
OPENROUTER_API_KEY=<key> NODE_PATH=<...> node tests/live_test.js <result.md>
```

## Notes

- This is a single static HTML file with no backend.
- The patient, caregiver, nurse, hospitals, and patient stories are fictional. Records before today (weights, walks, doses, practice) are made-up demo data.
- The practice items, patient stories, and caregiver messages were drafted by Gemini 4 Hydrogen from facts set by the author.
- Visual style: light pastel aurora background with translucent glass cards and a serif display face (Gowun Batang). The weight history before today is made-up demo data.
- Icons: [Phosphor Icons](https://phosphoricons.com/) (MIT License) and simple line icons. `assets/glass-cover.jpg` is an AI-generated illustration.
- This demo is not medical advice.
