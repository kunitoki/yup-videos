# Copyright (c) 2026 - kunitoki@gmail.com
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "mlx-audio==0.6.11",
#   "mlx==0.32.5",
#   "numpy==2.5.5",
#   "transformers==5.27.1",
# ]
# ///
"""Audition original Qwen VoiceDesign narrators locally on Apple Silicon."""

import argparse
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

import mlx.core as mx
from mlx_audio.tts.utils import load_model
import numpy as np


MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit"
SAMPLE = ("We're building a gain plug-in in YUP. Just like in JUCE, we'll use the same "
          "processor in a standalone app and a VST3.")
VOICES = {
    "01-studio": "American man in his thirties, warm mid-low voice, relaxed and matter-of-fact.",
    "02-mentor": "British woman in her forties, clear lower register, patient and quietly encouraging.",
    "03-engineer": "British man in his forties, lightly textured baritone, understated dry humor.",
    "04-workshop": "American woman in her thirties, warm mid-range voice, friendly and curious.",
    "05-colleague": "Italian man speaking fluent English with a light Italian accent, soft and conversational.",
    "06-producer": "Australian woman in her thirties, smooth alto, confident, brisk and informal.",
}
DIRECTION = (" Explain a hands-on audio tutorial to one colleague. Use natural contractions, "
             "short pauses and subtle changes of emphasis. No announcer or sales pitch.")
FILTERS = ",".join([
    "highpass=f=72",
    "equalizer=f=265:t=q:w=0.9:g=-1.8",
    "equalizer=f=3200:t=q:w=0.85:g=2.2",
    "adynamicequalizer=mode=cutabove:threshold=0.018:dfrequency=6600:tfrequency=6600:"
    "attack=2:release=75:ratio=3:range=3",
    "agate=threshold=-44dB:ratio=1.6:range=0.35:attack=3:release=140",
    "acompressor=threshold=-25dB:ratio=2.6:attack=8:release=140:knee=4",
])


def master(source, output):
    stats = subprocess.run([
        "ffmpeg", "-hide_banner", "-i", source, "-af",
        f"{FILTERS},ebur128=peak=true:framelog=verbose", "-f", "null", "-",
    ], check=True, stderr=subprocess.PIPE, text=True).stderr.split("Summary:")[-1]
    loudness = re.search(r"I:\s+([-\d.]+) LUFS", stats)
    peak = re.search(r"Peak:\s+([-\d.]+) dBFS", stats)
    if not loudness or not peak:
        raise ValueError(f"Cannot measure narration loudness: {stats}")
    # Target -18 LUFS without pushing true peaks above -1.8 dBTP.
    gain = min(-18 - float(loudness[1]), -1.8 - float(peak[1]))
    subprocess.run([
        "ffmpeg", "-v", "error", "-i", source, "-af", f"{FILTERS},volume={gain}dB",
        "-ar", "48000", "-c:a", "pcm_s24le", output,
    ], check=True)


def render(model, voice, spoken, output):
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output.parent) as tmp:
        mx.random.seed(43)
        parts = list(model.generate_voice_design(text=spoken, instruct=VOICES[voice] + DIRECTION,
                                                 language="English", max_tokens=350))
        if not parts:
            raise ValueError("Qwen returned no narration")
        audio = np.concatenate([np.array(part.audio).flatten() for part in parts]).astype("f")
        if not audio.size or not np.isfinite(audio).all() or np.abs(audio).max() < 0.001:
            raise ValueError("Qwen returned invalid or silent audio")
        raw = Path(tmp) / "raw.wav"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(parts[0].sample_rate),
            "-ac", "1", "-i", "-", "-c:a", "pcm_f32le", raw,
        ], input=audio.tobytes(), check=True)
        result = Path(tmp) / "master.wav"
        master(raw, result)
        result.replace(output)
    print(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", choices=VOICES)
    parser.add_argument("--text", default=SAMPLE, help="Short passage to narrate")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output and not args.voice:
        parser.error("Choose one --voice when specifying --output.")
    if not args.text.strip():
        parser.error("Narration must not be empty.")
    spoken = re.sub(r"\byup\b", "Yap", args.text, flags=re.IGNORECASE)
    for term, pronunciation in (("JUCE", "Juice"), ("VST3", "V S T three"), ("CMake", "C Make"),
                                ("REAPER", "Reaper"), ("Xcode", "X code"), ("SDK", "S D K"),
                                ("MIDI", "midi")):
        spoken = spoken.replace(term, pronunciation)
    model = load_model(MODEL)
    for voice in [args.voice] if args.voice else VOICES:
        render(model, voice, spoken, args.output or Path(f"out/voices/qwen/{voice}.wav"))


if __name__ == "__main__":
    main()
