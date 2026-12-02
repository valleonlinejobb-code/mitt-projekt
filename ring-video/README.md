# Ringvideo med ljud som växer

Neonringar där en rad bollar tar sig igenom ring efter ring. En nedräknare i mitten visar hur många ringar som är kvar.
Ljudet börjar dovt och tyst och blir högre, klarare och bredare för varje ring som bollarna tagit sig igenom.

## Installera
1. Python 3.10 eller nyare och **ffmpeg** (ffmpeg.org, måste gå att köra i terminalen).
2. `pip install -r requirements.txt`

## Köra
```
python make_video.py --audio vem_ar_som_oss.mp3 --start 45 --duration 30 --out ringar.mp4
```
- `--audio`: din ljudfil (mp3, wav, m4a). Utan den används ett eget stand-in-spår.
- `--start`: sekund i låten där klippet ska börja. Välj refrängen eller drop:en.
- `--duration`: videons längd, standard 30 sekunder.
- `--drop 62`: ange sekunden där refrängen börjar, så landar finalen (sista bollen igenom, fullt ljud) exakt där. Ersätter `--start`.
- `--balls` antal bollar (standard 5), `--seed` annat slumputfall, `--curve` lägre värde = ljudet växer tidigare.
- `--width 540` ger en snabbare förhandsvisning, standard är 1080×1920.
- `--silent`: video helt utan ljud, för att lägga på låten själv i TikTok eller CapCut. Skriver ut tiderna du kan passa låten mot.
- `--audio-only --out test.m4a` gör bara ljudet, på några sekunder, om du vill höra effekten först.

## Hur ljudet förbättras
Allt styrs av en kurva som följer hur många ringar bollarna hunnit igenom (ljudet följer alla bollar, inte bara den första).
| Det som ändras | Från | Till |
|---|---|---|
| Klarhet | Dovt, som genom en vägg (filter vid 300 Hz) | Fullt ljud (filtret öppnas) |
| Volym | cirka −10 dB under slutnivån | Full nivå |
| Bredd | Mono | Stereo |
| Bas och luft | Ingen extra | Bas och höga toner läggs till |
| Ihoplimning | Ingen | Mjuk begränsare |
Varje tionde ring ger dessutom en kort extra knuff i volym, och passas in på musikens närmaste slag (max 0,1 s flytt).
Ljudet kodas om tills den avkodade toppen är under −0,3 dBFS, så det klipper inte.

## Bra att veta
- Ingen låt ingår. Videon går att testa med det inbyggda stand-in-spåret.
- Blender används inte. Bilden är 2D, och det går snabbare och blir mer exakt att rita den direkt i kod.
- Rendering tar cirka 90 sekunder för 30 sekunder video i full storlek på en vanlig dator.
