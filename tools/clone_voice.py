# Copyright (c) 2026 - kunitoki@gmail.com
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "kanade-tokenizer @ git+https://github.com/frothywater/kanade-tokenizer.git@961f20bf892c59f391d0b6c5f7b88e70ed919b99",
#   "torch==2.10.0",
#   "torchaudio==2.10.0",
#   "praat-parselmouth==0.4.7",
# ]
# ///
"""Convert a batch of Michael readings to the episode narrator."""

import argparse
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

import numpy as np
import parselmouth as praat
from parselmouth.praat import call
import soundfile as sf
import torch
from kanade_tokenizer import KanadeModel, load_vocoder, vocode
from kanade_tokenizer.module.transformer import Attention


RATE = 24000


def pitch(sound):
    hz = sound.to_pitch_ac(pitch_floor=70, pitch_ceiling=300).selected_array["frequency"]
    if not np.any(hz > 0):
        raise ValueError("No voiced speech detected")
    return np.percentile(hz[hz > 0], [10, 50, 90])


def match_pitch(samples, target):
    sound = praat.Sound(samples, RATE)
    low, middle, high = pitch(sound)
    # Lift low notes toward the speaker's range without flattening the high notes.
    shifts = np.clip([target[0] - low, target[1] - middle, 0], -6, 11)
    manipulation = call(sound, "To Manipulation", 0.01, 70, 300)
    tier = call(manipulation, "Extract pitch tier")
    points = [(call(tier, "Get time from index", i), call(tier, "Get value at index", i))
              for i in range(1, call(tier, "Get number of points") + 1)]
    call(tier, "Remove points between", 0, sound.duration)
    for time, hz in points:
        call(tier, "Add point", time, hz + np.interp(hz, [low, middle, high], shifts))
    call([manipulation, tier], "Replace pitch tier")
    return call(manipulation, "Get resynthesis (overlap-add)").values[0].copy()


def soften_pauses(audio, source):
    # Detect pauses on the clean reading, before the converter adds breath noise.
    frames = source[:len(source) // 240 * 240].reshape(-1, 240)
    quiet = np.std(frames, axis=1) < 0.003
    edges = np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1, 2)
    for start, end in reversed(edges * 240):
        if end - start < 0.18 * RATE:
            continue
        left, right = start + 480, min(end, len(audio)) - 480
        distance = np.arange(right - left)
        ramp = np.clip(np.minimum(distance, distance[::-1]) / 1080, 0, 1)
        audio[left:right] *= 10 ** (-0.3 * (1 - np.cos(np.pi * ramp)))
        if start == 0 or end >= len(source) - 240:
            continue
        cut = int((right - left) * 0.3)
        i = (left + right - cut - 360) // 2
        j = i + cut
        fade = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, 360))
        audio[i:i+360] = audio[i:i+360] * (1 - fade) + audio[j:j+360] * fade
        audio = np.r_[audio[:i+360], audio[j+360:]]
    return audio


def write_clip(path, audio):
    with TemporaryDirectory(dir=path.parent) as tmp:
        raw = Path(tmp) / "raw.wav"
        sf.write(raw, audio, RATE, subtype="FLOAT")
        stats = subprocess.run([
            "ffmpeg", "-hide_banner", "-i", raw, "-af", "ebur128=peak=true:framelog=verbose",
            "-f", "null", "-",
        ], check=True, stderr=subprocess.PIPE, text=True).stderr.split("Summary:")[-1]
        loudness = re.search(r"I:\s+([-\d.]+) LUFS", stats)
        peak = re.search(r"Peak:\s+([-\d.]+) dBFS", stats)
        if not loudness or not peak:
            raise ValueError(f"Cannot measure narration loudness: {stats}")
        gain = min(-22.1 - float(loudness[1]), -1.5 - float(peak[1]))
        result = Path(tmp) / "clip.wav"
        sf.write(result, audio * 10 ** (gain / 20), RATE)
        result.replace(path)


@torch.inference_mode()
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("readings", type=Path, nargs="+")
    args = parser.parse_args()
    pcm = subprocess.check_output([
        "ffmpeg", "-v", "error", "-protocol_whitelist", "file", "-i", args.reference.resolve(),
        "-t", "11", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-",
    ])
    ref = np.frombuffer(pcm, dtype=np.float32).copy()
    if not 3 * RATE <= len(ref) <= 10 * RATE or not np.isfinite(ref).all():
        parser.error("Use 3 to 10 seconds of clean speech.")
    target = pitch(praat.Sound(ref, RATE))
    model = KanadeModel.from_pretrained("frothywater/kanade-25hz-clean").eval()
    if model.config.sample_rate != RATE:
        raise ValueError("Unexpected Kanade sample rate")
    # Kanade's CPU attention passes dropout to PyTorch even in eval mode.
    for layer in model.modules():
        if isinstance(layer, Attention):
            layer.dropout = 0.0
    vocoder = load_vocoder(model.config.vocoder_name).eval()
    args.output.mkdir(parents=True, exist_ok=True)
    for path in args.readings:
        if (args.output / path.name).resolve() in (path.resolve(), args.reference.resolve()):
            parser.error("Use a separate output directory.")
        source, rate = sf.read(path, dtype="float32")
        if rate != RATE or source.ndim != 1 or not np.isfinite(source).all() or not source.size:
            raise ValueError(f"Invalid Michael reading: {path}")
        mel = model.voice_conversion(torch.from_numpy(source), torch.from_numpy(ref))
        audio = vocode(vocoder, mel.unsqueeze(0)).squeeze().numpy()
        if not np.isfinite(audio).all() or abs(len(audio) - len(source)) > 512:
            raise ValueError(f"Invalid conversion: {path}")
        write_clip(args.output / path.name, soften_pauses(match_pitch(audio, target), source))


if __name__ == "__main__":
    main()
