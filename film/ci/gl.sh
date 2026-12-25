# sourced: on GitHub's machines (no graphics card) Mesa draws 3D about six times faster than Chrome's own software renderer. Measured 2026-12-25.
if [ -n "${GITHUB_ACTIONS:-}" ] && ls /usr/lib/x86_64-linux-gnu/dri/swrast_dri.so /usr/lib/x86_64-linux-gnu/libEGL.so.1 >/dev/null 2>&1; then
  export CHROME_FLAGS="--use-gl=angle --use-angle=gl-egl --disable-gpu-compositing --disable-accelerated-2d-canvas"
fi
