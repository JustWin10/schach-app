# Justins Trainings-App

Calisthenics und Bouldern: Wochenplan mit wechselnden Übungen, Eintragen, Pausen-Timer, Erinnerungen und ein Coach per Text oder Sprachnachricht.

- `web/`: die App. Änderungen sind ohne neue APK da.
- `server/`: Cloudflare Worker mit Speicher, Coach und Connector für Claude (`https://<server>/mcp/<zugangscode>`). `src/plan.js` ist nur der Startplan, danach liegt der Plan auf dem Server.
- `android/`: Hülle mit Mikrofon, Timer und Erinnerungen. Änderungen brauchen eine neue APK.

Ein Push auf `main` in diesem Ordner startet `.github/workflows/training.yml`. Die APK liegt danach im Release `training`. Secrets und Signierschlüssel sind dieselben wie bei der Schach-App.
