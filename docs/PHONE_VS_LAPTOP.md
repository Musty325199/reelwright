# Where each stage runs TODAY (2026-12-22), stated literally

"Phone only" = works from the phone with the laptop off. "Needs your computer" = a command or file step on the laptop. "Key only on your computer" = the API key lives in the local `.env`, which is never on the phone or in GitHub. Anything I did not test on a phone says **untested**.

| Stage | Where it runs today | What the phone can do today |
|---|---|---|
| Find topics | **Key only on your computer.** `npm run topics` in `core/` uses Tavily and a model key from `.env`. | The app shows the one saved batch (Went Dark, 22 Dec). It cannot start a new batch: "Give me 5 more" only shows the command. |
| Research | **Key only on your computer.** The live research scripts need Tavily, Gemini and Groq keys from `.env`. | The app shows the saved MoviePass run. The in-app research button runs on built-in example data only, never a real topic. |
| Facts review | **Phone only, for reading** a run that is already saved into the app. Getting a new run into the app needs your computer (export, commit, push; the site rebuilds). | Read, filter, open evidence. Nothing you do here is saved anywhere or sent anywhere. |
| Script generation | **Key only on your computer.** Needs a model key. | The Script screen shows example scripts only. No real script can be generated from the phone. |
| Script approval | The button works on the phone, but it records the approval **only in that phone browser** (local storage). The renderer reads the approval from the job file in the repo, and nothing carries the phone's tap there. So a real approval **needs your computer** (or hand-editing the job file on GitHub's website, untested). | Tap approve on an example script. It has no effect on any render. |
| Voice | **Cloud, inside the GitHub Actions render job** (Kokoro). Needs the job file already in the repo. Voice samples: their own workflow, also cloud. | Nothing in the app starts it. Starting a workflow from the GitHub website on a phone browser is **untested**. |
| Shot review | The screen works on the phone for the one saved example plan. Its "export" downloads a JSON file to the phone; to be used it must be committed to the repo as `shots.json`, which **needs your computer** (uploading it through GitHub's website is possible but untested). | Review and lock shots on the example plan. |
| Render | **Cloud (GitHub Actions, public repo, free).** Needs the job file and `shots.json` committed, and the Pixabay key as a GitHub secret (set). Start: GitHub website -> Actions -> render -> Run workflow. Whether the GitHub Mobile app can start it: **unverified** (the docs page I tried returned 404). | Nothing in the app starts it. |
| Delivery | A render makes a zip artifact (any signed-in GitHub user can download it from a public repo) or, with `publish_release` ticked, a direct .mp4 release asset. Direct links are tested from a computer (HTTP 200, attachment). | Opening a link on iPhone Safari and saving the .mp4 to Files: **untested**. Today's repo is public, so a finished video is public too. |

## What this means for "laptop off"
Today the laptop is needed for: finding topics, research, script generation, getting any approval into the job file, committing job and shot files. The cloud already does the voice and the render once the files are in the repo. The plan to move the rest off the laptop is `docs/SETUP.md` (Worker + job store + private repo). None of that is built yet.
