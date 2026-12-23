# Voice notes: the audio tour

One short recording per project, of me talking about it. Name the file after
the project's slug (its `slug` in `src/content/cases.json`), for example:

    alliander-hololens.mp3
    virtuele-brigade.m4a

`.mp3`, `.m4a`, `.ogg` and `.webm` all work. Drop the file in this folder and
the audio tour appears on that project's label and in its story ("Audio tour ·
in my own words"). A project without a file shows no button.

Exhibit 11, the next launch on the pad, has one too: name it `next-launch.mp3`
and it plays as that label's audio tour ("Audio tour · the countdown").

`npm run voice -- <folder with recordings>` makes them from raw recordings: the
audio-guide sound, then a frame round each: a button and two notes up as the handset starts the track,
an announcer saying which stop it is ("Exhibit 3. ARCam."), the recording, and
two notes down and the button let go as it ends. `npm run voice -- --frame` puts the frame on files
already here (once: a framed file is marked, and left alone after that). The
two bookends are in `scripts/voice-kit/`, and so are the announcer's lines once
they're made (`announcer/<slug>.mp3`): a line that's there is used as it is, so
you can record one yourself or swap one. A missing line is made by ElevenLabs
if `.env.local` has an `ELEVENLABS_API_KEY` (it's sent the line's text, nothing
else), and otherwise by the computer's own voice. `--say-again` makes them all
anew; `--frame --from=<commit>` frames files again from how they were at a
commit, before they were framed. How a name is said is `SAY` in
`scripts/voice-tour.mjs`.

Keep them short (a minute or two) and small: mono, around 64–96 kbps is plenty
for a voice.

## What they say

While a recording plays, its words light up on the page and the voice runs
along the line to the exhibit. For that each recording has two files beside it,
made by `python3 scripts/voice-words.py`:

- `<slug>.txt` is what's said, to read and to correct: one sentence a line, an
  empty line where a new thought starts, the announcer's line in [square
  brackets]. The script writes it once and never touches it again, so what you
  change stays. It hears names wrong, so read a new one through.
- `<slug>.json` is when each word is said, and how loud and how bright the
  voice is along the way. Leave it to the script.

`index.json` has every recording's length and the bars on its button.

Correcting a spelling needs nothing more. After adding or taking out words, or
swapping a recording, run `python3 scripts/voice-words.py <slug>`; `npm run
check` says which ones are out of step. For a new recording, run it without a
name: it does the ones that need it. Nothing is sent anywhere: it runs on your
own computer (the first lines of the script say what to install). Without these
files a recording plays all the same, only its words don't show.
