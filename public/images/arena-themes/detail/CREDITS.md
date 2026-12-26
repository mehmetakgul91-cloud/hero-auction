# Arena floor detail credits

These maps add real photographic surface detail to the painted arena floors
(see `public/arena-ground-detail.js`). They are built from **Poly Haven**
textures (https://polyhaven.com), released under **Creative Commons Zero
(CC0 1.0)**: https://creativecommons.org/publicdomain/zero/1.0/

The CC0 licence was checked on each asset's own Poly Haven page (26 Dec 2026).
Credit is not required; it is given here as thanks.

| Map | Poly Haven asset | Author | Licence |
| --- | --- | --- | --- |
| `ruins-stone.webp` | [Cobblestone Floor 001](https://polyhaven.com/a/cobblestone_floor_001) (`cobblestone_floor_001`, 2K diffuse + displacement) | Rob Tuytel | CC0 1.0 |
| `fjord-rock.webp` | [Rocks Ground 02](https://polyhaven.com/a/rocks_ground_02) (`rocks_ground_02`, 2K colour) | Rob Tuytel | CC0 1.0 |
| `savanna-earth.webp` | [Mud Cracked Dry 03](https://polyhaven.com/a/mud_cracked_dry_03) (`mud_cracked_dry_03`, 2K diffuse) | Dimitrios Savva (photo), Dario Barresi (processing) | CC0 1.0 |

Each map is a seamless (512 to 768 px, under 118 KB), neutral-grey high-pass of the photo's
luminance mixed with the stones' relief lit from the theme's sun side, built by
`tools/build-arena-ground-detail.py`. The source textures themselves are not
stored in the repository.
