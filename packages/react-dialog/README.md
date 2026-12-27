# @veit/react-dialog

Everything that lies on top of the page: one popup, one question, one picker. Each of them hangs on the browser history, so Back closes it.

**Peer dependencies:** `react`, `react-dom`, `lucide-react`, `@veit/intl`

| Component | Use |
|---|---|
| `VeitPopup` | Show, edit, create, step through. A sheet from below on narrow windows, centred otherwise. |
| `VeitConfirm` | Ask before something happens; with `input` also asks for a text. |
| `VeitPicker` | Choose one from a list. Long and loaded lists get a search field. |

## VeitPopup

```tsx
const { popup, show } = useVeitPopupState();
const { dirty, commitBaseline } = useVeitPopupForm({ draft, resolveBaseline: () => initial, resetDeps: [popup.open, id], track: popup.open });

<VeitPopup
  {...popup}
  title={t('room.edit')}
  busy={saving}
  dirty={dirty}
  save={{ onSave: () => api.save(draft), onSaved: commitBaseline }}
  remove={{ onRemove: () => api.remove(id), confirm: { title: t('room.delete'), message: t('common.confirmDelete') } }}
>
  …
</VeitPopup>
```

- `onSave` and `onRemove` only do the work. The popup closes itself afterwards; **throw to keep it open** (invalid input, failed request).
- Return the promise. `() => void save()` closes the popup before the request is done.
- A step that stays in the popup afterwards (TAN, thank-you page) is not a save: put your own button into `actions`.
- `save={{ formId }}` submits a `<form>` in the content; its `onSubmit` closes the popup by setting `open` to `false`.
- `dirty` makes closing ask first. Creating with valid defaults: `saveUnchanged`.
- Wizard: `subheader={<VeitStepper … />}`, `onBack`, `actions`. Back in the browser goes one step back too.
- Tabs: `subheader={<VeitTabBar … />}`.
- `over`: the area behind (map, stage) stays usable. `anchor`: a menu next to the click, a sheet on narrow windows.
- `deepLink`: the popup has its own address (`?id=…`), see `@veit/react-dialog-router`. The address has already changed when `onClose` runs: only clear your own state there, do not go back again.
- Without `save`, `remove`, `actions`, `extra` and `onBack` there is no footer; the X closes.
- Keep it mounted and switch `open`, otherwise there is no closing animation.

## VeitConfirm

```tsx
<VeitConfirm open={open} onClose={close} title={t('account.delete')} message={t('account.deleteHint')} confirmLabel={t('common.delete')}
  destructive onConfirm={deleteAccount} input={{ label: t('account.typeEmail'), expected: email, caseInsensitive: true }} />
```

`onConfirm(value)` gets the text. The question closes after success and stays open on `throw`.

## VeitPicker

```tsx
<VeitPicker open={open} onClose={close} title={t('calendar')} value={id} onSelect={setId}
  items={calendars.map((c) => ({ value: c.id, label: c.name, color: c.color }))} />
```

`items` may be a function `(query) => Promise<items>` (stable, `useCallback`). `none` adds “none of these” and selects `null`. `grid` shows tiles with a picture, `filters` stays above the list. Languages: `veitLanguagePickerItems(locales, current)`.

## Own overlays

A full screen or lightbox that is not a popup uses `useVeitPopupHistory(open, onClose)` for Back and `useVeitOverlayLayer(open)` for the z-index. `scripts/check-popups.mjs` rejects overlays without it, and `confirm()`/`alert()`.

Navigating right after closing: `await veitPopupHistorySettled()`, otherwise the pending Back leaves the new page.

## Texts

German and English are built in and follow `<html lang>`. More languages: `<VeitPopupTextsProvider value={{ save: t('common.save'), … }}>` once around the app.
