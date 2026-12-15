# Copyright (c) 2026 - kunitoki@gmail.com

default:
    @just -l

configure:
    just -f episodes/01/example/justfile configure

build target:
    just -f episodes/01/example/justfile build {{quote(target)}}

test:
    just -f episodes/01/example/justfile test

bootstrap:
    PATH="$HOME/.yup/bin:$PATH" node tools/bootstrap.mjs

storyboard:
    STORYBOARD=1 node tools/produce.mjs preview

episode number:
    node tools/produce.mjs {{quote(number)}}

preview:
    node tools/produce.mjs preview

voices:
    node tools/voice.mjs

qwen-voices:
    uv run --python 3.12 tools/qwen_voice.py

qwen-audio voice mode="01":
    node tools/produce.mjs {{quote(mode)}} --qwen-audio {{quote(voice)}}

captions number="preview":
    CAPTIONS_ONLY=1 node tools/produce.mjs {{quote(number)}}

audio:
    node tools/capture.mjs audio

capture:
    node tools/capture.mjs capture
