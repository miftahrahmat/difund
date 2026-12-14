# Fixture video uji

Dibuat dengan ffmpeg (hanya untuk fixture; server tidak memakai ffmpeg).

```sh
V='-c:v libx264 -crf 51 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 16k -shortest'
IN='-f lavfi -i color=c=black:s=1080x1920:r=30 -f lavfi -i anullsrc=r=8000:cl=mono'

# faststart (moov di depan)
ffmpeg $IN $V -t 12 -movflags +faststart uji-1080x1920-12s.mp4
# tanpa faststart (moov di akhir)
ffmpeg $IN $V -t 12 uji-1080x1920-12s-moovakhir.mp4
# 1080x1350
ffmpeg -f lavfi -i color=c=black:s=1080x1350:r=30 -f lavfi -i anullsrc=r=8000:cl=mono $V -t 12 -movflags +faststart uji-1080x1350-12s.mp4
# 5 detik
ffmpeg $IN $V -t 5 -movflags +faststart uji-1080x1920-5s.mp4
# narasi WAV 0,5 detik
ffmpeg -f lavfi -i anullsrc=r=8000:cl=mono -t 0.5 -c:a pcm_s16le uji-narasi.wav
```
