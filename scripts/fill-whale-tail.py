#!/usr/bin/env python3
"""Fill DSH's whale-tail APNG line art into solid silhouettes.

The source asset is a 28x28, 20fps APNG of a tail outline. This script closes
the open stem at the bottom of each frame, flood-fills the exterior, and writes
a new APNG with a solid black shape on white. The Swift icon tint path then
colours that silhouette with the brand blue.

Requires ffmpeg with the APNG encoder.

    python3 scripts/fill-whale-tail.py INPUT.png OUTPUT.png
"""

import argparse
import collections
import pathlib
import subprocess

W = H = 28
FPS = 20
FRAME_SIZE = W * H * 4


def decode(src: pathlib.Path) -> bytes:
    return subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(src),
        "-f", "rawvideo", "-pix_fmt", "rgba", "-",
    ])


def encode(frames: bytes, dst: pathlib.Path) -> None:
    subprocess.run([
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{W}x{H}",
        "-r", str(FPS), "-i", "-",
        "-f", "apng", "-plays", "0", str(dst),
    ], input=frames, check=True)


def fill_frame(frame: bytes) -> bytes:
    mask = [[0] * W for _ in range(H)]
    for y in range(H):
        for x in range(W):
            i = (y * W + x) * 4
            r, g, b, a = frame[i:i + 4]
            luma = (r * 299 + g * 587 + b * 114) // 1000
            coverage = (255 - luma) * a / 255
            mask[y][x] = int(coverage > 64)

    # The outline leaves the stem open at the bottom. Close that one gap
    # explicitly instead of dilating the whole image, which would add blocky
    # protrusions to the flukes.
    rows = [y for y in range(H) if any(mask[y])]
    if rows:
        y = max(rows)
        xs = [x for x in range(W) if mask[y][x]]
        if xs:
            for x in range(min(xs), max(xs) + 1):
                mask[y][x] = 1

    # Flood-fill the exterior from the borders. Any zero pixel not reached is
    # inside the closed tail and becomes solid.
    outside = [[0] * W for _ in range(H)]
    queue = collections.deque()
    for x in range(W):
        for y in (0, H - 1):
            if not mask[y][x] and not outside[y][x]:
                outside[y][x] = 1
                queue.append((x, y))
    for y in range(H):
        for x in (0, W - 1):
            if not mask[y][x] and not outside[y][x]:
                outside[y][x] = 1
                queue.append((x, y))

    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < W and 0 <= ny < H and not mask[ny][nx] and not outside[ny][nx]:
                outside[ny][nx] = 1
                queue.append((nx, ny))

    out = bytearray()
    for y in range(H):
        for x in range(W):
            solid = not outside[y][x]
            # Black shape on white: Swift reads darkness as coverage.
            out += bytes((0, 0, 0, 255) if solid else (255, 255, 255, 255))
    return bytes(out)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("src", type=pathlib.Path)
    parser.add_argument("dst", type=pathlib.Path)
    args = parser.parse_args()

    raw = decode(args.src)
    if len(raw) % FRAME_SIZE:
        raise SystemExit(f"unexpected raw frame size: {len(raw)}")
    count = len(raw) // FRAME_SIZE
    filled = b"".join(
        fill_frame(raw[i * FRAME_SIZE:(i + 1) * FRAME_SIZE])
        for i in range(count)
    )
    args.dst.parent.mkdir(parents=True, exist_ok=True)
    encode(filled, args.dst)
    print(f"filled {count} frames -> {args.dst}")


if __name__ == "__main__":
    main()
