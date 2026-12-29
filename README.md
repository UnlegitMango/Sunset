# Sunset

A simple launcher for Dauntless 1.14.7. Play solo, host for friends, or join a friend.

**Credit: [Addison2k](https://github.com/addison2k/DauntlessForever).** Sunset is a fork of Dauntless Forever. The game
servers, the set-up and the code that downloads and starts the game are Addison2k's work. Sunset is a separate
project and is not endorsed by Dauntless Forever.

## Playing

1. Choose a name and press **Download**. The game comes straight from Epic's servers. If you already have 1.14.7,
   choose **Copy the game I already have** instead: Sunset makes its own copy and leaves the original alone.
2. **Play solo** runs everything on your PC.
3. **Host for friends** does the same and gives you a join code. Windows asks for permission once, to open the game's
   ports. They close again when you stop.
4. **Join friend** takes that code. Your Slayer travels with you and comes home when you close the game.

Finish character creation and the tutorial in solo before you join someone.

### Friends who are not in your house

Hosting works on your home network. For friends elsewhere, everyone installs [Tailscale](https://tailscale.com/download)
and the host shares their PC with them there. Then pick the Tailscale address before you press Host. Radmin VPN and
Hamachi do not work: the game's backend only accepts private network addresses.

Sunset does not use the Dauntless Forever relays, friends list or Infinite.

### Where things are

Sunset was called Sunlight before Sol 0.50, and folders with that name are still used if they are there.

`%LOCALAPPDATA%\Sunset` holds the settings, the logs and each version's save (`versions\<version>\data`). **Tools >
Bring my Slayer** copies a 1.14.7 Slayer over from Dauntless Forever, which keeps its own. Do not run both launchers at the same time: they use the
same ports.

## Mods

Mods that change the server files set `keepServerFiles` in `launcher.json`. Sunset then leaves changed files alone until
it brings newer server files, and says so when that happens.

## Separate from Dauntless Forever

Sunset does not look at Addison2k's repositories or servers. The server files and the list of game files (the
manifest) ship inside it, and the game sits in its own folder (`Sunset_1.14.7`). An update of Dauntless Forever changes
nothing here. Changes from there only come in when somebody merges them into this repository.

Based on Addison2k's launcher 0.5.20 and 1.14.7 server files 2026-12-24, without the Dauntless Forever start logo
(`bin/Logo.mp4`), which is artwork the licence does not cover. The newest ones are not on GitHub: since 0.5.0 they are
listed at `https://files1.dauntlessforever.com/df/v1/list.json`.

## Updates

Sunset looks for new versions on its own public releases page and installs them when it closes, or at once with the
**Restart to update** button.

Versions are named Sol 0.50, Sol 0.51 and so on. To publish one, raise the version in `package.json` (0.53.0 is
Sol 0.53) and put the files on `main` of the public repository `Sunset`. GitHub builds it there and puts it on the
releases page. The public repository gets one commit for each release; work in progress stays in the private one.

## Building

Needs Windows and Node.js 22.

```
npm ci
npm test
npm run dist
```

The installer lands in `dist`. GitHub also builds one for every push: Actions > Build Sunset > Artifacts.

`npm start` runs it from source. `DL_MOCK=1` pretends the game is installed, so the window can be tried on any system.

The new code is in `src/sunset` and `resources/sunset`. `src/main`, `resources/tools` and `resources/versions` are
Addison2k's. The rest of the original launcher was removed; it is still in the git history.

## Licence

AGPL-3.0-only, like the original. See [NOTICE.txt](NOTICE.txt). If you share a changed version, share its source too and
keep the credits. Dauntless belongs to its owners; this is an unofficial fan project and contains no game files.
