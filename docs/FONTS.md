# Video fonts (burned into the video; separate from the app's UI fonts)

All bundled in `render/fonts`, all SIL Open Font License 1.1 (free to use, embed and modify; may not be sold on their own; modified versions must not use a Reserved Font Name). The render copies every `.ttf` there next to the subtitle files and ffmpeg's subtitle filter finds them by internal family name. The app's own UI fonts are loaded by the app from its npm packages and are not read by the render.

| Internal family | Used for | Made from | Copyright / licence |
|---|---|---|---|
| RW Display | card titles and big numbers (look: Paper and ink) | Bricolage Grotesque ExtraBold, static instance | OFL 1.1 (the font's own notice) |
| RW Body | card body text; caption style "Plain" | Instrument Sans Bold, static instance | Copyright 2022 The Instrument Sans Project Authors; OFL 1.1 |
| RW Mono | card kickers, labels | JetBrains Mono SemiBold, static instance | OFL 1.1 |
| RW Caption Serif | caption style "Editorial plate" | Source Serif 4 variable (`@fontsource-variable/source-serif-4` 5.3.2), instanced at weight 700, Latin subset | © 2014-2021 Adobe Systems Incorporated, Reserved Font Name "Source"; OFL 1.1. Renamed to "RW Caption Serif" because the licence forbids reusing the Reserved Font Name on a modified font. Licence text: `render/fonts/OFL-SourceSerif4.txt` |

Looks and caption styles are data in `core/src/looks.ts`; the job file picks them: `"style": { "look": "paper-ink", "captions": "plain" | "editorial" }`, or the render flags `--look` / `--captions`.
