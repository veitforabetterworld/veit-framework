# @veit/react-controls

Small accessible controls: `VeitSwitch`, `VeitSettingsToggleRow`.

**Peer dependencies:** `react`, `react-dom`, `lucide-react`, `@veit/react-dialog`, `@veit/react-dnd` (Wischen in
`VeitTabPanel`, `VeitStepperSwipeArea`, `VeitChartFrame`; sortierbare `VeitInlineEditableList`) mit `@dnd-kit/core`,
`@dnd-kit/sortable`, `@dnd-kit/utilities` sowie `@veit/react-upload` (`VeitPersonListRow`). Keine davon ist optional:
der Einstieg exportiert alle Bausteine, Hosts brauchen die Pakete also im Workspace.

**Theming:** Tailwind semantic classes only; host app must provide compatible CSS variables / utilities.
