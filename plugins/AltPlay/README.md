# AltPlay for TIDAL

> ## BETA - work in progress
>
> AltPlay is in an **early beta phase**. It works, but expect rough edges, occasional
> glitches after TIDAL updates, and features that may still change or break. Use it at
> your own risk and please report anything that misbehaves. Do not rely on it as your
> only way to play music.

Play tracks from **your own music library** - a Jellyfin server or **local folders on
your computer** - instead of TIDAL whenever a matching file exists, up to hi-res lossless.
A [TidaLuna](https://github.com/Inrixia/TidaLuna) plugin. Got a higher-quality rip, a
version TIDAL removed, or something that was never on TIDAL at all? AltPlay finds it in
your library and plays it, while TIDAL's UI keeps working as usual.

![The AltPlay library page](../../assets/altplay/library.png)

## What it does

> All of the below is **beta** and may not work perfectly in every case.

- **Automatic replacement** - when a track you play on TIDAL strictly matches a file in
  your Jellyfin library or your local folders, AltPlay swaps the audio to your own file. TIDAL keeps the
  queue, progress, scrobble and transitions; the provider stream is kept in sync with
  TIDAL's clock.
- **Native mode for shared songs** - if the song also exists on TIDAL, TIDAL plays it
  natively (real artist/album links, full-screen view, lyrics and credits all work) while
  only the audio comes from your library.
- **Quality-aware badge** - TIDAL's audio-quality badge becomes the AltPlay control. It
  shows the quality of the stream that is actually playing, with a jellyfish marker
  coloured by tier (gold hi-res, teal lossless, grey when TIDAL is playing).
- **Only replace when better** - optional setting to swap in your file **only** when it is
  a higher quality tier than what TIDAL streams. A per-song override always wins.
- **Best copy wins** - if a song exists more than once (say a 16-bit copy on Jellyfin and
  a 24-bit/96kHz file on disk), AltPlay plays the higher quality tier.
- **Track-list markers** - rows that have a match in your library show a small jellyfish
  next to the quality tags.
- **AltPlay library page** - a dedicated, TIDAL-styled page (top-level sidebar button)
  listing your whole library (Jellyfin and local files): sortable, filterable, with play
  and shuffle.
  Artist and album open the real TIDAL pages when the song exists there.
- **Footer + full-screen takeover** - songs that exist only on your server play "like any
  other song": the footer player shows their title, artist, cover and progress, and the
  full-screen view uses your artwork.
- **Search integration** - your library shows up in TIDAL's search suggestions in its own
  AltPlay section.
- **Jellyfin sign-in** - connect with **Quick Connect** (no password needed) or the
  classic username and password.
- **Local files** - add music folders and AltPlay indexes them (tags, artwork, audio
  format). See [Local files](#local-files) below.

## In action

**Same song, better quality.** Without AltPlay, TIDAL streams this track at 96 kbps:

![Without AltPlay - TIDAL streams 96 kbps](../../assets/altplay/without-altplay.png)

With AltPlay, the lossless file from your Jellyfin library plays instead - shown by the
jellyfish badge and its quality (16-bit 44.1kHz):

![With AltPlay - lossless from Jellyfin](../../assets/altplay/with-altplay.png)

**Your library in TIDAL's search.** Matches from your server appear in their own AltPlay
section at the top of the suggestions:

![AltPlay results in TIDAL's search](../../assets/altplay/search.png)

## Installation

> Requires [TidaLuna](https://github.com/Inrixia/TidaLuna). AltPlay is only tested on the
> desktop TIDAL app.

1. Install [TidaLuna](https://github.com/Inrixia/TidaLuna).
2. In TIDAL, open **Luna Settings → Plugin Store**.
3. Add this store URL:
   ```
   https://github.com/FlazeIGuess/tidaluna-plugins/releases/download/latest/store.json
   ```
4. Install **AltPlay** from the store. It is clearly marked **[BETA]**.

## Setup

### Jellyfin

1. Open AltPlay's settings in Luna.
2. Enter your Jellyfin server URL (e.g. `http://192.168.1.10:8096`).
3. Sign in with **Quick Connect** (enter the shown code in your Jellyfin app under
   *Settings → Quick Connect*) or with your username and password.
4. AltPlay syncs a local index of your library. Once synced, matches and the library page
   are available.

### Local files

1. Open AltPlay's settings in Luna, section **Local files**.
2. Click **Add folder…** (or type one absolute path per line into *Music folders*) and
   press **Save & scan**. Subfolders are included.
3. Luna asks once per AltPlay version whether the plugin may access your **file system**
   and your **network** (a server on `localhost`, see below). Allow both, otherwise local
   files can't play. If your library contains ALAC, DSD, WavPack or APE files, Luna also
   asks to **run programs** (ffmpeg).
4. After the first scan, later scans only read new or changed files. The index refreshes
   by itself every 30 minutes, or right away with **Save & scan**.

## Local files

| Format | How it plays | Hi-res |
| --- | --- | --- |
| FLAC, WAV | file as is | yes, e.g. 24-bit/192kHz |
| AIFF / AIFF-C | rewritten to WAV on the fly, sample for sample | yes |
| MP3, AAC (M4A), Ogg Vorbis, Opus | file as is | lossy |
| ALAC (M4A), WavPack, APE | decoded by **ffmpeg** to PCM, no resampling | yes |
| DSD (DSF, DFF) | converted by **ffmpeg** to 24-bit/176.4kHz PCM | yes, as PCM |

- **ffmpeg is optional.** It is only needed for the formats marked above. AltPlay looks
  for it automatically (PATH, Homebrew, winget, Chocolatey, Scoop) once such files are
  found; you can also enter its path in the settings. Without ffmpeg those files are
  skipped and the settings show how many.
- **Seeking works in every format**, also for ffmpeg-decoded files.
- **Artwork** comes from `cover.jpg` / `folder.jpg` / `front.jpg` (also `.png`, `.webp`)
  in the folder, otherwise from the picture embedded in the file.
- **Offline folders** (NAS asleep, drive unplugged) keep their tracks in the index, so
  they don't have to be read again once they are back. A track that can't be played falls
  back to TIDAL's audio; the library player stops after three failures in a row.
- Hidden files, macOS `._` files and NAS housekeeping folders (`@eaDir`, `#recycle`) are
  ignored.

### How local playback works (and why it is safe)

TIDAL runs as a web page, which may not open files from your disk. AltPlay therefore
starts a small HTTP server inside TIDAL's own process that only listens on `127.0.0.1`.
It only answers requests that carry a random key created at every start, only serves
audio files inside the folders you added, and rejects foreign `Host` headers (no DNS
rebinding). Nothing leaves your computer.

### Hi-res: what to expect

AltPlay delivers your files **bit for bit** (or, for AIFF, ALAC, WavPack and APE, sample
for sample) to the audio engine of TIDAL's window. That is the same path Jellyfin
playback in AltPlay uses, and it has the same limits:

- Playback runs through Chromium's audio output, not TIDAL's own player. TIDAL's
  **exclusive mode** does not apply. The operating system mixes and, if needed,
  resamples to the output device's rate. For the best result set your output device (or
  DAC) to the file's sample rate, e.g. in *Audio MIDI Setup* on macOS or the device's
  *Advanced* properties on Windows.
- TIDAL's volume slider controls AltPlay's stream too. Below 100 % that is a digital
  volume change, so keep it at 100 % and set the volume on your amp or DAC for an
  unaltered signal.
- DSD is played as PCM (24-bit/176.4kHz), not as native DSD or DoP.
- Files above 384 kHz are resampled to 384 kHz by ffmpeg.

## Beta status and known limitations

AltPlay is beta software. Please keep in mind:

- Sources: **Jellyfin** and **local folders**. Other media servers are planned.
- Matching is strict but not perfect - a wrong or missing match can happen. Use the
  per-song toggle in the badge overlay to force or disable a replacement.
- TIDAL is a moving target. App updates can temporarily break parts of the UI integration
  until the plugin is updated.
- Playback streams through a small local proxy to work around renderer network stalls
  (Jellyfin) or from a local file server (local files, see above).
- Local files are matched to TIDAL tracks by title, artist and duration. Files without a
  stored duration (e.g. FLACs written without a sample count) are skipped; the settings
  show how many.
- This is a personal project shared as-is, with no warranty. See the license.

## Development

Requires [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io). From the repository
root:

```sh
pnpm install
pnpm run watch
```

`pnpm run watch` builds with hot reload and serves a DEV store on `http://localhost:3000`,
which appears under **Plugin Store** in Luna Settings while developing.

## Credits

Built on [TidaLuna](https://github.com/Inrixia/TidaLuna) by Inrixia.

## License

MIT - see [LICENSE](../../LICENSE).
