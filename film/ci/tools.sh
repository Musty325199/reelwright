#!/usr/bin/env bash
# ffmpeg, espeak-ng and Mesa. The packages are kept in ~/film-tools (cached between runs), because Ubuntu's download server is sometimes very slow.
D="$HOME/film-tools"; mkdir -p "$D"; ok(){ which ffmpeg espeak-ng >/dev/null && ls /usr/lib/x86_64-linux-gnu/dri/swrast_dri.so /usr/lib/x86_64-linux-gnu/libEGL.so.1 >/dev/null 2>&1; }
ok && exit 0
if ls "$D"/*.deb >/dev/null 2>&1; then sudo dpkg -i --force-depends --force-confold "$D"/*.deb >/tmp/dpkg.log 2>&1; ok && { echo "tools from the cache"; exit 0; }; fi
O="-o Acquire::Retries=4 -o Acquire::http::Timeout=15 -o Acquire::https::Timeout=15"; L="ffmpeg espeak-ng libegl1 libgl1-mesa-dri"
for i in 1 2 3; do
  timeout 120 sudo apt-get $O update -qq; timeout 240 sudo apt-get $O install -y -qq --download-only $L && { rm -f "$D"/*.deb; sudo cp /var/cache/apt/archives/*.deb "$D"/ 2>/dev/null; sudo chown -R "$USER" "$D"; }
  timeout 240 sudo apt-get $O install -y -qq $L >/dev/null && ok && { echo "tools installed"; exit 0; }; sleep 5
done
which ffmpeg >/dev/null   # without Mesa it still works, only slower
