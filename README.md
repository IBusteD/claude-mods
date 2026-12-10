# claude-mods

Mods for Claude Code.

## limits-mood

A band above the prompt with two rows, the 5-hour window and the week: a long segmented bar, the percent used and when it resets (`до 18:40`, `до пт 10:00`). Each row is green under 50%, yellow to 80% and red past it, and the app's accent and background follow the busiest window. Hover a row for advice: what to do at this level, your pace against the time elapsed in the window, and the reset time. Sound cues: done, Claude needs you, limit (80%, 95%, 100%), error and compaction. `/limits` prints the limits, `/limits-sound` toggles the sounds. On Windows terminals the sounds play through PowerShell. It replaces `limits-band` and `sounds`, so don't enable them together.

```
/plugin install limits-mood --marketplace IBusteD/claude-mods
```

## limits-band

An always-on row above the prompt that shows your usage limits: the 5-hour and 7-day windows as a bar with the percent used and the time until each resets, plus how full the context window is. Colors turn yellow at 70% and red at 90%. Limits appear after the first response and only on a Claude subscription; on API billing only the context fill is shown.

## sounds

Sound cues so you can look away while Claude works: a rising chime when a turn longer than 15 seconds finishes, a double ping when Claude waits for you (a permission prompt or a question), a falling tone when a usage limit passes 80% or 95%, a low tone on an error, and a soft sweep after the conversation is compacted. `/sounds` toggles them, `/sounds test` plays them all. On Windows the cues play through PowerShell.

```
/plugin install sounds --marketplace IBusteD/claude-mods
```

## auto-compact

Compacts the conversation by itself, between turns, once the context window passes a threshold (80% by default), keeping the current task, decisions, touched files and open problems. `/autocompact 70` sets the threshold, `/autocompact off` disables it, `/autocompact` shows the current state.

```
/plugin install auto-compact --marketplace IBusteD/claude-mods
```

## Install

At the prompt of a terminal Claude Code session:

```
/plugin install limits-band --marketplace IBusteD/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```
claude plugin install limits-band --marketplace IBusteD/claude-mods
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `IBusteD/claude-mods`, then Add plugin.
