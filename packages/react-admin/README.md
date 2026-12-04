# @veit/react-admin

Der Adminbereich jeder App: `VeitAdminLayout` (Anmeldung, Admin-Rolle aus dem zentralen Konto, Reiter), `VeitAdminUsersPage` (Konten mit Rollen und letzter Anmeldung, nur lesend, Link zur Konsole des zentralen Kontos) und `VeitAdminSettingsPage` (Einstellungen der App mit Mailversand und Test-Mail). Server-Gegenstück: `registerFastifyAdminUsers` aus `@veit/auth-server/fastify` und `registerFastifyAppSettings` aus `@veit/app-settings/fastify`.

Anleitung: [docs/admin.md](../../docs/admin.md).
