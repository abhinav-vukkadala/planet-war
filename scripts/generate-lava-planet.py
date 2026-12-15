"""Bake Deep-Fold's MIT Lava World noise and palette onto a seamless globe map.

Adapted from NoAtmosphere/NoAtmosphere.gdshader and LavaWorld/Rivers.gdshader.
Source: https://github.com/Deep-Fold/PixelPlanets/tree/8ec6ee3
License: static/art/deep-fold-license.txt
Requires NumPy and Pillow. Run from the checkout root.
"""
from pathlib import Path

import numpy as np
from PIL import Image


def fract(value):
    return value - np.floor(value)


def smooth(value):
    fraction = np.clip(value, 0, 1)
    return fraction * fraction * (3 - 2 * fraction)


def noise(x, y, seed):
    def random(i, j):
        return fract(np.sin(i % 20 * 12.9898 + j % 10 * 78.233) * 15.5453 * seed)

    i, j = np.floor(x), np.floor(y)
    fx, fy = smooth(x-i), smooth(y-j)
    return (
        (random(i,j) * (1-fx) + random(i+1,j) * fx) * (1-fy) +
        (random(i,j+1) * (1-fx) + random(i+1,j+1) * fx) * fy
    )


def fbm(x, y, seed, octaves):
    result = np.zeros_like(x)
    for octave in range(octaves):
        frequency = 2**octave
        result += noise(x*frequency, y*frequency, seed)/(2*frequency)
    return result


def palette(parameter, colors):
    steps = np.asarray(colors, dtype=float)
    ramp = np.clip(parameter, 0, 1)*(len(steps)-1)
    start = np.minimum(ramp.astype(int), len(steps)-2)
    alpha = (ramp-start)[..., None]
    return steps[start]*(1-alpha) + steps[start+1]*alpha


def main():
    height, width = 512, 1024
    v, u = np.mgrid[:height,:width].astype(float)
    u /= width
    v /= height - 1
    # Keep the original nested value-noise approach and volcanic palette.
    # Advance exactly one noise period around longitude to make the spin seamless.
    terrain = fbm(u*20, v*10, 1.551, 4)
    strata = fbm(u*20+terrain, v*10+terrain, 1.551, 3)
    rivers = fbm(u*20+terrain*2.5, v*10+terrain*2.5, 2.527, 4)
    rock = palette(smooth((strata-.18)*1.7), [(61,41,54),(82,51,63),(143,77,87)])
    heat = palette(smooth((rivers-.55)*4.7), [(173,47,69),(230,69,57),(255,137,51)])
    glow = smooth((rivers-.555)/.055)[..., None]
    planet = rock*(1-glow)+heat*glow
    # Fade longitudinal detail at the poles to avoid pinching at high latitudes.
    polar = smooth(np.sin(np.pi*v)*7)[...,None]
    planet = planet*polar+planet.mean(axis=1,keepdims=True)*(1-polar)
    output = Path("static/art/deep-fold-lava.webp")
    Image.fromarray(np.clip(planet,0,255).astype("uint8")).save(output, quality=91)


if __name__ == "__main__":
    main()
