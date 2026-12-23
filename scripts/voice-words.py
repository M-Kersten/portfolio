# The audio tour's words: what's said in each recording, and when. The site
# lights them up as they're said and lets my voice run along the line to the
# exhibit (src/lib/voice.ts), and they're there to read without any sound.
#
#   python3 scripts/voice-words.py                 every recording that needs it
#   python3 scripts/voice-words.py arcam           just these, done again
#   python3 scripts/voice-words.py --all           all of them, done again
#
# For src/assets/voice/<slug>.mp3 it makes two files beside it:
#
#   <slug>.txt    what's said, to read and to correct. One sentence a line, an
#                 empty line where a new thought starts, and the announcer's
#                 line in [square brackets]. It's written once, by a speech
#                 model that mishears names, so read it through. After that
#                 it's yours: this never writes over one that's there.
#   <slug>.json   when each word of the .txt is said, and how loud and how
#                 bright the voice is along the way. Never edited by hand.
#
# and index.json: every recording's length and the bars its button is drawn with.
#
# Correcting a spelling in the .txt needs nothing more. After adding or taking
# out words, run this for that recording: it finds every word's place in the
# sound again (`npm run check` says when one is out of step).
#
# It all happens on this computer: no recording is sent anywhere. It needs
# ffmpeg on the path and `pip install faster-whisper`; the two models download
# themselves the first time (3 GB for the one that writes the .txt, 95 MB for
# the one that finds the words' places).
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VOICE = ROOT / 'src/assets/voice'
RATE = 16000  # what both models listen at
HZ = 40  # how many times a second the loudness and the tone are kept
BARS = 18  # the bars on the button (src/components/exhibit/VoiceNote.tsx)
# a level from 0 to 63 as one character (src/lib/voice.ts reads them back)
LEVELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'


def decode(file):
    """A recording as mono samples, -1 to 1."""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(file), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


# ---------------------------------------------------------------- the words


def hear(pcm):
    """What's said, as a first draft of the .txt: a sentence a line, an empty
    line after a pause of a second or more."""
    from faster_whisper import WhisperModel

    names = ', '.join(c['title'] for c in json.loads((ROOT / 'src/content/cases.json').read_text('utf8')))
    model = WhisperModel('large-v3', device='cpu', compute_type='int8')
    said, _ = model.transcribe(pcm, language='en', word_timestamps=True, condition_on_previous_text=False, initial_prompt=f'I talk about my projects: {names}.')
    out, line, last = [], [], 0.0
    for w in (w for s in said for w in s.words):
        if not line and out and w.start - last > 1:
            out.append('')
        line.append(w.word.strip())
        last = w.end
        if re.search(r'[.!?]$', line[-1]):
            out.append(' '.join(line))
            line = []
    if line:
        out.append(' '.join(line))
    # (the announcer says which exhibit it is before I start)
    if out and out[0].lower().startswith('exhibit'):
        out[0] = f'[{out[0]}]'
    return '\n'.join(out) + '\n'


def words_of(text):
    """The .txt's words, as the site splits them (src/lib/voice.ts)."""
    return re.sub(r'^\[(.*)\]$', r'\1', text, flags=re.M).split()


# ---------------------------------------------------------------- their places

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split()


def number(n):
    """A number the way it's said: 20 is "twenty", 2020 is "twenty twenty"."""
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f' {ONES[n % 10]}' if n % 10 else '')
    if 1100 <= n < 2000 or 2010 <= n < 2100:
        return f'{number(n // 100)} {number(n % 100)}'
    if n < 1000:
        return f'{ONES[n // 100]} hundred' + (f' {number(n % 100)}' if n % 100 else '')
    return f'{number(n // 1000)} thousand' + (f' {number(n % 1000)}' if n % 1000 else '')


def letters(word):
    """A word as the letters the model knows (A to Z and the apostrophe)."""
    word = re.sub(r'\d+', lambda m: f' {number(int(m[0]))} ', word.replace('’', "'").replace('&', ' and '))
    word = word.translate(str.maketrans('éèëêáàäâíìïîóòöôúùüûç', 'eeeeaaaaiiiioooouuuuc'))
    return re.sub(r"[^A-Z']", '', word.upper())


def places(pcm, words):
    """Where each word is said: (start, end) in seconds. The words are known,
    so this only has to find them: the likeliest way through the sound that
    says all of them, in order. Between two words it may pass over anything
    that isn't in the text (an "uh", a word said twice), at a small cost."""
    import onnxruntime as ort
    from huggingface_hub import hf_hub_download

    repo = 'Xenova/wav2vec2-base-960h'
    vocab = json.loads(Path(hf_hub_download(repo, 'vocab.json')).read_text('utf8'))
    model = ort.InferenceSession(hf_hub_download(repo, 'onnx/model_quantized.onnx'), providers=['CPUExecutionProvider'])
    blank, gap = vocab['<pad>'], vocab['|']

    # how likely each letter is, 50 times a second: 16 seconds at a time, each
    # heard with two more on either side so no word is cut in half
    hop, step, pad = 320, 16 * RATE, 2 * RATE
    chunks = []
    for at in range(0, len(pcm), step):
        lo, hi = max(0, at - pad), min(len(pcm), at + step + pad)
        x = pcm[lo:hi]
        x = (x - x.mean()) / (x.std() + 1e-7)
        y = model.run(None, {model.get_inputs()[0].name: x[None].astype(np.float32)})[0][0]
        y = y - np.logaddexp.reduce(y, axis=1, keepdims=True)
        first, count = (at - lo) // hop, (min(len(pcm), at + step) - at) // hop
        part = y[first : first + count]
        # (the last frame or two of the recording fall short of a whole one)
        chunks.append(np.pad(part, ((0, count - len(part)), (0, 0)), mode='edge') if len(part) < count else part)
    score = np.concatenate(chunks)
    # between words: a silence, or anything at all at a price
    other = np.delete(score, [blank], axis=1).max(axis=1) - 1.5
    score[:, gap] = np.maximum(np.maximum(score[:, gap], score[:, blank]), other)

    path, owner = [], []  # the letters in order, and the word each belongs to
    for i, w in enumerate(words):
        path.append(gap)
        owner.append(-1)
        for c in letters(w) or 'E':
            path.append(vocab[c])
            owner.append(i)
    path.append(gap)
    owner.append(-1)
    # each letter may be held, and be followed by a breath of nothing
    states = np.full(2 * len(path) + 1, blank)
    states[1::2] = path
    skip = np.zeros(len(states), bool)  # a letter straight after the one before it, unless it's the same
    skip[3::2] = states[3::2] != states[1:-2:2]
    best = np.full(len(states), -np.inf)
    best[:2] = score[0, states[:2]]
    came = np.zeros((len(score), len(states)), np.int8)
    for t in range(1, len(score)):
        ways = np.stack([best, np.r_[-np.inf, best[:-1]], np.where(skip, np.r_[-np.inf, -np.inf, best[:-2]], -np.inf)])
        came[t] = ways.argmax(axis=0)
        best = ways.max(axis=0) + score[t, states]
    s = len(states) - 1 if best[-1] >= best[-2] else len(states) - 2
    spans = [[None, None] for _ in words]
    for t in range(len(score) - 1, -1, -1):
        if s % 2 and owner[s // 2] >= 0:
            span = spans[owner[s // 2]]
            span[0] = t * hop / RATE
            if span[1] is None:
                span[1] = (t + 1) * hop / RATE
        s -= int(came[t, s])
    return spans


# ---------------------------------------------------------------- the voice


def packed(values):
    return ''.join(LEVELS[int(v)] for v in np.clip(np.round(np.asarray(values) * 63), 0, 63))


def voice(pcm):
    """How loud and how bright the voice is, HZ times a second, each 0 to 1:
    silent (the hiss under the voice) is 0 and its loudest moments are 1; a
    dark hum is 0 and a sharp s is 1."""
    n = RATE // HZ
    count = len(pcm) // n
    window = np.hanning(2 * n)
    x = np.pad(pcm, (n // 2, 2 * n))
    frames = np.stack([x[i * n : i * n + 2 * n] for i in range(count)]) * window
    db = 20 * np.log10(np.sqrt((frames**2).mean(axis=1)) + 1e-6)
    top, floor = np.percentile(db, 98), np.percentile(db, 4)
    loud = np.clip((db - floor - 5) / (top - floor - 5), 0, 1)
    power = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    hz = np.fft.rfftfreq(2 * n, 1 / RATE)
    centre = (power * hz).sum(axis=1) / (power.sum(axis=1) + 1e-9)
    lo, hi = np.percentile(centre[loud > 0.3], [5, 95])
    tone = np.clip((centre - lo) / (hi - lo), 0, 1)
    # (evened out over an eighth of a second, so the wave's pitch glides)
    tone = np.convolve(np.pad(tone, 2, mode='edge'), np.ones(5) / 5, mode='valid')
    bars = [np.percentile(part, 80) for part in np.array_split(loud, BARS)]
    bars = 0.2 + 0.8 * (np.array(bars) - min(bars)) / (max(bars) - min(bars) + 1e-6)
    return packed(loud), packed(tone), packed(bars)


# ---------------------------------------------------------------- the files


def main():
    asked = [a for a in sys.argv[1:] if not a.startswith('--')]
    recordings = {f.stem: f for f in sorted(VOICE.iterdir()) if f.suffix in ('.mp3', '.m4a', '.ogg', '.webm')}
    for slug in asked:
        if slug not in recordings:
            sys.exit(f'No recording called {slug} in src/assets/voice.')
    index_file = VOICE / 'index.json'
    index = json.loads(index_file.read_text('utf8')) if index_file.exists() else {}
    index = {slug: index[slug] for slug in recordings if slug in index}
    for slug, file in recordings.items():
        txt, out = VOICE / f'{slug}.txt', VOICE / f'{slug}.json'
        was = json.loads(out.read_text('utf8')) if out.exists() else {}
        fresh = txt.exists() and slug in index and was.get('bytes') == file.stat().st_size and len(was.get('times', [])) == 2 * len(words_of(txt.read_text('utf8')))
        if (asked and slug not in asked) or (not asked and fresh and '--all' not in sys.argv):
            continue
        pcm = decode(file)
        if not txt.exists():
            txt.write_text(hear(pcm), 'utf8')
            print(f'{slug}: written down. Read {txt.relative_to(ROOT)} through: names come out wrong.')
        words = words_of(txt.read_text('utf8'))
        spans = places(pcm, words)
        loud, tone, bars = voice(pcm)
        out.write_text(
            json.dumps({'bytes': file.stat().st_size, 'length': round(len(pcm) / RATE, 2), 'hz': HZ, 'loud': loud, 'tone': tone, 'times': [round(t * 100) for span in spans for t in span]}, separators=(',', ':')) + '\n',
            'utf8',
        )
        index[slug] = {'length': round(len(pcm) / RATE, 2), 'bars': bars}
        print(f'{slug}: {len(words)} words placed')
    index_file.write_text(json.dumps(dict(sorted(index.items())), indent=2) + '\n', 'utf8')


if __name__ == '__main__':
    main()
