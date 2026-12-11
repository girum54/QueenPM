# QueenPM Mobile (Flutter)

A view-only phone app: people open it to see what they'll be working on.
It takes no input. Tasks are created, assigned and moved through GitHub or
the QueenPM web app; the phone just reflects it.

Design: `../design/mobile/` (screens 1–5, `queenpm-mobile-screens.png` for an overview).

This folder is a self-contained Flutter project. It shares nothing with the web
app's `package.json`; run every command below from inside `mobile/`.

## Setup

Flutter SDK lives in `C:\src\flutter` (stable channel), with `C:\src\flutter\bin` on PATH.

```powershell
flutter pub get
```

On a slow connection, Flutter's engine downloads can stall. A local mirror that
fetches them with aria2c lives in `C:\src\flutter-mirror`:

```powershell
node C:\src\flutter-mirror\mirror.cjs
```

```powershell
$env:FLUTTER_STORAGE_BASE_URL = "http://127.0.0.1:8899"
```

## Run

```powershell
flutter run -d web-server --web-port 5180 --web-hostname 127.0.0.1
```

Then open http://127.0.0.1:5180 in Edge. `flutter run -d edge` also works and adds hot reload.

## Check

```powershell
flutter analyze
```

```powershell
flutter test
```

## Layout

```
lib/
  main.dart              app entry, phone-width frame on wide screens
  theme.dart             colours (monochrome + one red for problems) and Geist type
  models.dart            Task, Sprint, ActivityEvent; totals are computed, not stored
  sample_data.dart       fake sprint until the app talks to the backend
  screens/
    home_shell.dart      text-only bottom bar
    board_screen.dart    1 · Board: column counts as tabs, filter by person
    task_screen.dart     2 · Task: facts, GitHub, subtasks (read-only)
    mine_screen.dart     3 · Mine: next up, then the rest
    sprint_screen.dart   4 · Sprint: points left, burndown, per person, per epic
    activity_screen.dart 5 · Activity: task log, All / GitHub / Web
  widgets/
    common.dart          status circle, headers, section labels, problem tag
    task_row.dart        one task in a list
```

Material comes from the `material_ui` package (Flutter 3.50 moved it out of the SDK),
so imports use `package:material_ui/material_ui.dart`.

## Next

- Real data from `../backend` in place of `sample_data.dart`
- A login, so "Mine" knows who you are
- Open the PR on GitHub from the task screen
