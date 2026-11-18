# Phone test (Live Coach in Chrome on the OPPO)

Live tracking runs in the phone's Chrome, not Expo Go. Camera needs a "secure" page, so one Chrome flag is set once.

1. PC: in C:\Users\raanj\boxing-app run `$env:EXPO_PUBLIC_AI_FEATURES='1'; npx expo start --web --port 8081` (PowerShell). Phone and PC on the same Wi-Fi.
2. Phone Chrome: open `chrome://flags`, search "Insecure origins treated as secure", enable it, type `http://192.168.1.5:8081`, tap Relaunch. (PC IP may change; check with ipconfig.)
3. Phone Chrome: open `http://192.168.1.5:8081`, finish onboarding, Discover > Technique Library > Jab > Check my form > Live coach.
4. Tick consent, Start round, allow camera. Prop the phone, step back until the whole body is in frame.
5. Drop one hand to your hip for 1 s, twice, with a few seconds between. Expect the counter to rise, the voice to say "Hands up.", and a score after 60 s (or Stop after 20 s+).
