# @veit/react-chat

Chat-Bausteine für alle Apps: `VeitChat` (Rahmen), `VeitChatTranscript` (scrollt, klebt am Ende, „Neue Nachrichten ↓“),
`VeitChatMessage` (`user` / `other` / `assistant`, Gruppen, Zeit, Aktionen), `VeitChatToolCalls` (Werkzeugaufrufe mit
Lauf-Daten), `VeitChatTyping`, `VeitChatComposer` (wächst bis 5 Zeilen, Enter sendet, `leading`/`trailing`) und
`VeitChatEmpty` (Leerzustand ohne Vorschläge).

Doku: [docs/components/chat.md](../../docs/components/chat.md). Tests der reinen Logik: `pnpm --filter @veit/react-chat test`.

Hosts ergänzen in `tailwind.css` `@source "…/veit-framework/packages/react-chat/src";`; die Tokens
(`max-w-chat-bubble`, `pb-chat-composer`, `animate-chat-dot`) stehen in `@veit/react-controls/theme.css`.
