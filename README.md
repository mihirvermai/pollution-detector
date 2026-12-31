# Pollution Detector

A scroll-driven 3D story about what breathing Delhi's air does to your lungs.

As you scroll, a realistic 3D man stands in front of a hazy Delhi skyline (Qutub Minar, India Gate, Lotus Temple, Jama Masjid, the Metro) and breathes. His lungs show through a window in his chest and turn from pink to fully black over 30 years, while the sky fills with smog. Each section explains one part of the problem:

1. What PM2.5 is and how small it is
2. Delhi's PM2.5 levels compared with the WHO guideline and India's standard
3. Why winter is worst, where the pollution comes from, and the AQI bands
4. Where the particles go inside the body, and the diseases they are linked to
5. What it does to children's lungs
6. The cigarette-equivalent of a day in Delhi's air
7. Years of life expectancy lost
8. What you can do about it
9. Sources

Every figure on the page comes from a published source (WHO, IQAir, AQLI / University of Chicago, Lung India, Berkeley Earth, US EPA, CPCB), listed in the last section. The 3D lungs are an illustration, not a medical model.

## Run it

It is a static site with no build step. Three.js loads from a CDN.

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Deploy

GitHub Pages: Settings → Pages → Deploy from a branch → `main` / root.

## Accessibility

- All facts are in the HTML text; the 3D canvas is decorative (`aria-hidden`).
- Respects `prefers-reduced-motion`, and has a Pause motion button.
- Skip link, visible focus styles, and Hindi lines marked with `lang="hi"`.

## Files

- `index.html` – the story and its content
- `style.css` – layout and styles
- `main.js` – the Three.js scene: the human, the lungs, breathing and the scroll-driven camera
- `skyline.js` – the Delhi skyline layers and smog
- `assets/human/` – the 3D human and its textures

## Credits

The 3D human is the avatar Male_Adult_17 from the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox), MIT License (see `assets/human/LICENSE-Rocketbox.txt`). The lungs, airways, pulmonary vessels and heart in `assets/organs/lungs.glb` come from BodyParts3D, © The Database Center for Life Science, licensed under CC BY-SA 2.1 Japan (see `assets/organs/LICENSE-BodyParts3D.txt`); that file is shared under the same license. The skyline is drawn in code.
