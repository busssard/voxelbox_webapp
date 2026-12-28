"""Pulsating sphere for the VoxelBox (20x20x20 RGB LEDs, one 24000 byte UDP packet per frame).

Based on examples/pulsating-sphere/python_example.py from
https://codeberg.org/VoxelBox/voxelbox, changed: real cube centre (9.5 instead
of 10), soft edge, no axis lines, time limit, black frame at the end.

    python3 pulsating_sphere.py                     # 60 s to the real box
    python3 pulsating_sphere.py --host 127.0.0.1    # local simulator
    python3 pulsating_sphere.py --seconds 0         # until Ctrl+C
"""
import argparse
import colorsys
import math
import socket
import time

N = 20
FRAME_BYTES = N * N * N * 3
CENTRE = (N - 1) / 2
R_MIN, R_MAX = 2.5, 9.5
PULSE_S = 3.0    # seconds per pulse
COLOUR_S = 15.0  # seconds per trip around the colour wheel

# (byte offset, distance to centre) for every voxel, order x + y*20 + z*400
VOXELS = [((x + y * N + z * N * N) * 3, math.dist((x, y, z), (CENTRE,) * 3))
          for z in range(N) for y in range(N) for x in range(N)]


def radius(t):
    return R_MIN + (R_MAX - R_MIN) * (0.5 - 0.5 * math.cos(2 * math.pi * t / PULSE_S))


def frame(t):
    data = bytearray(FRAME_BYTES)
    r = radius(t)
    for off, d in VOXELS:
        level = min(1.0, r - d + 0.5)  # soft edge, one voxel wide
        if level > 0:
            rgb = colorsys.hsv_to_rgb((t / COLOUR_S + d / 40) % 1.0, 1.0, level)
            data[off:off + 3] = bytes(int(c * 255) for c in rgb)
    return bytes(data)


def main():
    p = argparse.ArgumentParser(description="Pulsating sphere for the VoxelBox")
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
