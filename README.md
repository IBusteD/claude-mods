# claude-mods

Mods for Claude Code.

## limits-mood

A band above the prompt with two rows, the 5-hour window and the week: a 30-segment bar, the percent used, when it resets and the time left (`до 18:40 · осталось 2ч 15м`, `до пт 10:00 · осталось 3д 4ч`). Before the first response it shows a gray placeholder. Each row is green under 50%, yellow to 80% and red past it, and the app's accent and background follow the busiest window. Hover a row for advice: what to do at this level, your pace against the time elapsed in the window, and the reset time. Sound cues: done (after a reply that took 15 seconds or more), Claude needs you, limit (80%, 95%, 100%), error and compaction. `/limits` prints the limits, `/limits-sound` toggles the sounds and `/limits-sound test` plays them all. On Windows terminals the sounds play through PowerShell.

```
/plugin install limits-mood --marketplace IBusteD/claude-mods
```

## auto-compact

Compacts the conversation by itself, between turns, once the context window passes a threshold (80% by default), keeping the current task, decisions, touched files and open problems. `/autocompact 70` sets the threshold, `/autocompact off` disables it, `/autocompact` shows the current state.

```
/plugin install auto-compact --marketplace IBusteD/claude-mods
```

## Install

At the prompt of a terminal Claude Code session:

```
/plugin install limits-mood --marketplace IBusteD/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```
claude plugin install limits-mood --marketplace IBusteD/claude-mods
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `IBusteD/claude-mods`, then Add plugin.
