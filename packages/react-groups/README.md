# @veit/react-groups

React-Bausteine für die Gruppen des zentralen Kontos: `VeitGroupBadge` (Name, Pfad gemessen gekürzt),
`VeitGroupPicker` (Mehrfachauswahl aus meinen Gruppen als Baum, Suche) und `VeitShareTarget` („Privat“ oder Gruppen mit
Heimatgruppe, Link ins Konto). Texte de/en über `texts`. Doku: [docs/components/gruppen.md](../../docs/components/gruppen.md).

Hosts tragen `veit-framework/packages/react-groups/src` in Tailwinds `@source` ein und bauen `@veit/groups` mit
(`build:deps`): Baum und Pfad kommen aus `@veit/groups/tree`. Braucht `@veit/react-controls` und `lucide-react`.

Eigenes Paket statt `@veit/react-account`: die Bausteine stehen in den Dienst-Oberflächen (Teilen-Dialoge, Listen),
nicht auf der Kontoseite, und brauchen weder deren Abhängigkeiten (Dialoge, QR-Codes) noch deren REST-Client.
