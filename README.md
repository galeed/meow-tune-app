# Meow Tune App

Aplicación web de masterización de audio que se ejecuta **100% en tu navegador**. Sin cuentas, sin subidas, sin backend. Todo el procesamiento ocurre en tu dispositivo usando la Web Audio API.

Basada en [Pureform](https://github.com/nameless-sys-dev/pureform) de [nameless-sys-dev](https://github.com/nameless-sys-dev), con perfiles de masterización adicionales, internacionalización (ES/EN), temas TUI retro y masterización por referencia.

## Características

- **Masterización local**: importa WAV, FLAC, M4A o MP3 y exporta un master en WAV de 24 bits / 48 kHz.
- **16 perfiles de masterización**: 8 inspirados en BandLab (Universal, Fuego, Claridad, Cinta, Natural, Cinemático, Espacial, Impacto) y 8 inspirados en EaseUS (Broadcast Ready, Pop Polish, Hip-Hop Punch, Arena Rock, Acoustic & Folk, EDM Festival, Vintage Tape, Warm Analog Glue).
- **8 perillas ajustables**: graves, calidez, unión, estéreo, volumen, aire, eco y reverb.
- **Masterización por referencia**: sube una canción de referencia y la app ajusta el EQ y el loudness para acercarse a su perfil sonoro.
- **Internacionalización**: interfaz en español e inglés, con cambio instantáneo sin recargar.
- **5 temas visuales**: default, verde fósforo, ámbar CRT, cian neón y synth rosa, con efecto CRT (scanlines y glow).
- **Comparación A/B**: escucha el original y el master, con opción de igualar el nivel para una comparación justa.
- **100% determinista**: la misma entrada y los mismos ajustes producen siempre el mismo resultado. Sin IA generativa.

## Ejecutar en local

```bash
npm install
npm run dev
