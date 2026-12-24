#!/bin/bash
# usage: polish_voice.sh <project>   narration.wav -> cleaned voice (keeps narration_raw.wav)
# No echo/reverb (it made the voice metallic). Only: rumble cut, a little less mud, a little presence, gentle even-out.
P=$1; cd $P/data; [ -f narration_raw.wav ] || cp narration.wav narration_raw.wav
ffmpeg -v error -y -i narration_raw.wav -af "highpass=f=80,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=3000:t=q:w=1.1:g=1.8,deesser=i=0.25:f=0.5,acompressor=threshold=-22dB:ratio=2.2:attack=15:release=220:makeup=2,alimiter=limit=0.92:level=0" narration.wav && echo "voice polished"
