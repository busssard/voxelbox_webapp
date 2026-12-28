"""Rotating tesseract (4D hypercube) for the VoxelBox (20x20x20 RGB LEDs, one 24000 byte UDP packet per frame).

16 vertices, 32 edges, turning slowly in the xw and yz planes at once, projected
from 4D to 3D with perspective. The colour fades blue, red, green, blue once per
minute. The inner cube (small w) runs a little behind the outer one (big w) on
that trip, so the two stay distinguishable while they swap places.
Sending part is the same as in pulsating_sphere.py.

    python3 tesseract.py                     # 60 s to the real box
    python3 tesseract.py --host 127.0.0.1    # local simulator
    python3 tesseract.py --seconds 0         # until Ctrl+C
"""
import argparse
import colorsys
import itertools
import math
import socket
import time

N = 20
FRAME_BYTES = N * N * N * 3
CENTRE = (N - 1) / 2
STRIDE = (3, 3 * N, 3 * N * N)  # byte step per voxel along x, y, z

XW_S = 40.0      # seconds per full turn in the xw plane (inner and outer cube swap every half turn)
YZ_S = 60.0      # seconds per full turn in the yz plane
COLOUR_S = 60.0  # seconds for blue, red, green and back to blue
W_HUE = 0.09     # hue lead of the outer cube, and lag of the inner one
EYE_W = 3.0      # distance of the 4D eye, smaller = stronger size difference inner/outer
GAMMA = 2.2      # the LEDs are linear, so brightness steps are shaped here
EDGE_LEVEL = 0.75
EDGE_R = 1.25    # with gamma 2.2 this keeps the light per line nearly constant between LED positions
VERTEX_R = 1.5

VERTICES = list(itertools.product((-1, 1), repeat=4))
EDGES = [(i, j) for i, j in itertools.combinations(range(16), 2)
         if sum(a != b for a, b in zip(VERTICES[i], VERTICES[j])) == 1]

HUES = 1536


def wheel(white):
    """Linear RGB (0 to 255) for every hue step."""
    return [[255 * (c + (1 - c) * white) ** GAMMA for c in colorsys.hsv_to_rgb(i / HUES, 1.0, 1.0)]
            for i in range(HUES)]


EDGE_RGB = wheel(0.0)
VERTEX_RGB = wheel(0.35)


def hue_index(t, w):
    # hue 2/3 is blue, 1 is red, 4/3 is green, 5/3 is blue again
    return int((2 / 3 + t / COLOUR_S + W_HUE * w) * HUES) % HUES


def vertices(t):
    """Projected vertices at time t as (x, y, z, perspective factor), in LED units 0 to 19."""
    a, b = 2 * math.pi * t / XW_S, 2 * math.pi * t / YZ_S
    ca, sa, cb, sb = math.cos(a), math.sin(a), math.cos(b), math.sin(b)
    pts = []
    for x, y, z, w in VERTICES:
        x, w = x * ca - w * sa, x * sa + w * ca
        y, z = y * cb - z * sb, y * sb + z * cb
        f = 1 / (EYE_W - w)
        pts.append((x * f, y * f, z * f, f))
    # zoom so the outermost vertex always touches the wall: fills the box, never leaves it
    fit = CENTRE / max(abs(c) for p in pts for c in p[:3])
    return [(CENTRE + x * fit, CENTRE + y * fit, CENTRE + z * fit, f) for x, y, z, f in pts]


def frame(t):
    data = bytearray(FRAME_BYTES)
    pts = vertices(t)

    def light(off, level, rgb):
        k = level ** GAMMA
        for i in (0, 1, 2):
            v = int(rgb[i] * k)
            if v > data[off + i]:
                data[off + i] = v

    def span(mid, half):
        return range(max(0, math.ceil(mid - half)), min(N - 1, math.floor(mid + half)) + 1)

    for i, j in EDGES:
        p, q = pts[i], pts[j]
        d = [q[k] - p[k] for k in range(3)]
        m = max(range(3), key=lambda k: abs(d[k]))  # walk slice by slice along the longest axis
        u, v = (m + 1) % 3, (m + 2) % 3
        len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
        if len2 < 1e-9:
            continue
        su, sv = d[u] / d[m], d[v] / d[m]
        hu, hv = EDGE_R * math.hypot(1, su), EDGE_R * math.hypot(1, sv)
        for cm in span((p[m] + q[m]) / 2, abs(d[m]) / 2 + EDGE_R):
            em = cm - p[m]
            for cu in span(p[u] + su * em, hu):
                eu = cu - p[u]
                for cv in span(p[v] + sv * em, hv):
                    ev = cv - p[v]
                    s = max(0.0, min(1.0, (em * d[m] + eu * d[u] + ev * d[v]) / len2))
                    dist = math.sqrt((em - s * d[m]) ** 2 + (eu - s * d[u]) ** 2 + (ev - s * d[v]) ** 2)
                    if dist < EDGE_R:
                        w = EYE_W - 1 / (p[3] + (q[3] - p[3]) * s)
                        light(cm * STRIDE[m] + cu * STRIDE[u] + cv * STRIDE[v],
                              EDGE_LEVEL * min(1.0, EDGE_R - dist), EDGE_RGB[hue_index(t, w)])

    for x, y, z, f in pts:
        rgb = VERTEX_RGB[hue_index(t, EYE_W - 1 / f)]
        for cz in span(z, VERTEX_R):
            for cy in span(y, VERTEX_R):
                for cx in span(x, VERTEX_R):
                    level = min(1.0, VERTEX_R - math.dist((x, y, z), (cx, cy, cz)))
                    if level > 0:
                        light((cx + cy * N + cz * N * N) * 3, level, rgb)
    return bytes(data)


def main():
    p = argparse.ArgumentParser(description="Rotating tesseract for the VoxelBox")
    p.add_argument("--host", default="voxelbox.coderdojo.red")
    p.add_argument("--port", type=int, default=5005)
    p.add_argument("--fps", type=float, default=30)
    p.add_argument("--seconds", type=float, default=60, help="0 = until Ctrl+C")
    a = p.parse_args()

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.connect((a.host, a.port))  # connected, so "port unreachable" replies show up as errors
    print(f"sending to {sock.getpeername()} at {a.fps} fps, {a.seconds or 'unlimited'} s")

    sent, errors = 0, {}
    start = time.monotonic()

    def send(data):
        nonlocal sent
        try:
            sock.send(data)
            sent += 1
        except OSError as e:
            errors[str(e)] = errors.get(str(e), 0) + 1

    try:
        n = 0
        while not a.seconds or n / a.fps < a.seconds:
            send(frame(n / a.fps))
            n += 1
            time.sleep(max(0, start + n / a.fps - time.monotonic()))
    except KeyboardInterrupt:
        pass
    took = time.monotonic() - start
    for _ in range(3):  # UDP can lose packets, so repeat the black frame
        send(bytes(FRAME_BYTES))
        time.sleep(0.05)
    print(f"{sent} packets accepted by the network stack in {took:.1f} s "
          f"({n / took:.1f} fps), errors: {errors or 'none'}")


if __name__ == "__main__":
    main()
