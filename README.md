# claude-mods

Mods for Claude Code.

## limits-band

An always-on row above the prompt that shows your usage limits: the 5-hour and 7-day windows as a bar with the percent used and the time until each resets, plus how full the context window is. Colors turn yellow at 70% and red at 90%. Limits appear after the first response and only on a Claude subscription; on API billing only the context fill is shown.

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
