# yup-videos

**From JUCE to YUP** builds a stereo delay one lesson at a time. Episode 01 starts with a measurable signal path: two channels in, two out, half amplitude. The [series plan](plans/series.md) describes the six lessons. The [pilot script](episodes/01/scenes.json) drives both narration and animation.

## Episode 01: Building a Gain Plugin

Use macOS, Xcode, CMake 3.31+, Ninja, Git and `just`. To follow the bootstrap segment, install [yup-cli](https://github.com/kunitoki/yup-cli#installing). The executable is named `yup`. Start in an empty directory:

```sh
export PATH="$HOME/.yup/bin:$PATH"
yup version
yup new gain --template plugin --no-git
cd gain
```

The recorded template starts with a synth. To reproduce this lesson in that fresh directory, replace its `yup.yaml`, `CMakeLists.txt` and `justfile` with the files in [episodes/01/example](episodes/01/example). Copy `src/StereoGain.cpp` and `tests/Gain.cpp` into the matching folders. Run `yup sync`. The example only compiles the new processor, not the template's instrument. If you already have this repository, skip this step and `cd episodes/01/example` instead.

`yup.yaml` distinguishes the internal target prefix `gain` from the host-visible `StereoGain`. `yup sync` generates `yup.lock` and `cmake/yup_bootstrap.cmake`. Keep both with the source. Run sync again after changing the manifest. The bootstrap reads the lock before `project()` and `yup_bootstrap_dependencies()` makes the pinned framework available to `yup_audio_plugin`.

From the project root:

```sh
just configure
just build gain_standalone_plugin
just build gain_vst3_plugin
just test
open build/StereoGain.app
```

Configure writes Ninja rules to `build/` and fetches missing dependencies. The `gain_shared` target compiles [one processor](episodes/01/example/src/StereoGain.cpp); each wrapper links it. `PLUGIN_IS_SYNTH OFF` makes this an effect, with stereo input and output buses declared in the processor. `PLUGIN_COPY_AFTER_BUILD OFF` keeps the VST3 out of your system folders.

The generic editor displays the registered **Gain** parameter. Use headphones and keep live monitoring off to avoid feedback. To hear the effect, add `build/VST3/Release` to a test host's VST3 search paths and rescan. Insert **StereoGain** on a stereo track. The default 0.5 drops the level by 6.02 dB. With the effect still on, set Gain to 1 for unity or 0 for silence. The processor reads the target once per block. `yup::SmoothedValue<float>` ramps to it over 20 ms (960 samples at 48 kHz) to avoid clicks. Both channels follow the same ramp, even across block boundaries.

## Produce locally

Return to the `yup-videos` root for production. Use Node 22.17+ with npm, Chrome in `/Applications`, and FFmpeg with ffprobe. For host renders use REAPER in `~/Applications`. No cloud account is needed.

```sh
npm ci --prefix tools
just voices
just bootstrap
just audio
just storyboard
just preview
```

`just bootstrap` records the CLI version and real template creation under `work/`, then runs `yup sync` in `episodes/01/example`. `just audio` records the build commands and REAPER comparisons. `just storyboard` renders representative frames under `work/preview/`. Open `out/preview/01-building-a-gain-plugin.mp4` to review the lesson. This cut omits window captures, not the CLI or build walkthrough.

### Narration

Previews and episodes default to `michael-me`: Kokoro's Michael reading converted locally with Kanade to match `work/michael-reference.wav`. Put 3-10 seconds of clean speech in that ignored file. The first render uses `uv`, Python 3.12 and FFmpeg to set up the converter. It matches the speaker's pitch, softens breaths and shortens pauses without speeding up speech. The reference recording stays local.

`just voices` auditions four unconverted Kokoro readings in `out/voices/`. To render without a reference, set `YUP_VOICE=am_michael` or another [Kokoro voice ID](https://www.npmjs.com/package/kokoro-js), e.g. `YUP_VOICE=af_heart just preview`. Regenerate the video after changing voices: speech duration determines scene cuts and captions.

The first synthesis downloads the [full-precision ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and `kokoro-js` are Apache-2.0 licensed. Synthesis runs locally on the CPU, with no script uploads or per-character charges. Unchanged clips are reused from `work/narration/`. Check Remotion's separate licensing terms before publishing.

### Qwen voice auditions

On Apple Silicon, run `just qwen-voices` to compare six synthetic narrators in `out/voices/qwen/`. The first run downloads Qwen3-TTS 1.7B VoiceDesign (8-bit) using `uv` and Python 3.12. MLX generates speech locally from text descriptions only. FFmpeg cleans and levels each take. YUP is spoken as "Yap" without changing the captions.

After `just bootstrap` and `just audio`, select a filename without its extension, e.g. `just qwen-audio 01-studio`. This mixes the Episode 01 soundtrack with music and the REAPER comparisons in `out/audio/01/`. Append `preview` to omit the screen-capture scenes and write to `out/audio/preview/`. Neither command replaces the video.

### Music and graphics

Choose the local master in [the episode JSON](episodes/01/scenes.json) with `music.file` relative to `~/Music/TheDailyGlitch` and `music.bpm` set to its tempo. The master is not distributed. The Y! animation uses the first eight beats. Music ducks for speech, disappears during each eight-second comparison and returns for a 6.5-second fade to black. The mixer checks both comparisons against the original PCM before encoding.

The waveform shows the minimum and maximum sample in each screen column, separately for left and right. Both passes use the same scale. The first comparison switches from bypass to 0.5. The last keeps the effect enabled and switches from 0.5 to 1.

For code slides, `show` selects zero-based lines from the source excerpt for each narration cue. Use it to display only the line or two being discussed. The format graph distinguishes the available wrappers from the two built in this episode.

### Final capture

```sh
just capture
just episode 01
```

`just audio` exercises the real host without window capture. Each run stages a separate VST3, original loop and REAPER profile under `work/take-*`. The profile reads only the saved CoreAudio device and format settings from your REAPER preferences. It never writes to your normal configuration. If the device is unavailable, choose a connected device in REAPER, then quit once to save the selection. `just capture` repeats that process with screenshots. Grant the invoking app **System Settings > Privacy & Security > Screen & System Audio Recording**, relaunch it, and allow Terminal automation when prompted. Keep only the dedicated demo windows in frame. Review all captures for private information.

`just episode 01` requires the verified capture, not just the audio take. If a recorded source or asset changed, rerun `just capture`. Review the MP4, thumbnail, SRT, chapters and transcript in `out/01/` before starting episode 02. Keep `work/`, `build/` and `out/` local.
