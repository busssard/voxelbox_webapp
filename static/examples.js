// Python examples for the code window and for learn.html. Every one runs in tests/python.mjs.
export const EXAMPLES = [
  { id: 'lamp', name: 'One lamp', code: `# x goes to the right, y goes down, z goes away from you
def voxel(x, y, z, t):
    if x == 10 and y == 10 and z == 0:
        return 255, 0, 0
` },
  { id: 'floor', name: 'A floor', code: `# y is 19 at the very bottom
def voxel(x, y, z, t):
    if y == 19:
        return 0, 80, 255
` },
  { id: 'wall', name: 'A wall that moves', code: `# t is the time in seconds, so the wall moves
def voxel(x, y, z, t):
    wall = int(t * 5) % 20
    if x == wall:
        return 255, 160, 0
` },
  { id: 'ball', name: 'A ball', code: `# all lamps closer than 7 to the middle
def voxel(x, y, z, t):
    d = distance(x, y, z, 9.5, 9.5, 9.5)
    if d < 7:
        return 255, 40, 120
` },
  { id: 'breathe', name: 'A ball that breathes', code: `# sin() swings between -1 and 1, so the size swings too
def voxel(x, y, z, t):
    size = 6 + 3 * sin(t * 2)
    d = distance(x, y, z, 9.5, 9.5, 9.5)
    if d < size:
        return rainbow(d / 12 + t / 10)
` },
  { id: 'sea', name: 'The sea', code: `# two waves on top of each other
def voxel(x, y, z, t):
    height = 9 + 3 * sin(x * 0.5 + t * 2) + 2 * cos(z * 0.5 + t)
    if abs(y - height) < 1:
        return 120, 220, 255
    if y > height:
        return 0, 40, 130
` },
  { id: 'spiral', name: 'A double spiral', code: `# two balls on every floor, on opposite sides of a circle
def voxel(x, y, z, t):
    angle = y * 0.4 + t * 2
    a = 6 * cos(angle)
    b = 6 * sin(angle)
    if distance(x, y, z, 9.5 + a, y, 9.5 + b) < 2.2:
        return 255, 90, 0
    if distance(x, y, z, 9.5 - a, y, 9.5 - b) < 2.2:
        return 0, 130, 255
` },
  { id: 'snow', name: 'Snow', code: `# 80 flakes, each with a place and a speed
flakes = []
for i in range(80):
    flakes.append((randint(0, 19), randint(0, 19), randint(0, 19), 2 + random() * 4))

lit = set()

# frame() runs once before each picture
def frame(t):
    lit.clear()
    for x, y, z, speed in flakes:
        lit.add((x, int(y + speed * t) % 20, z))

def voxel(x, y, z, t):
    if (x, y, z) in lit:
        return 220, 235, 255
    if y == 19:
        return 60, 80, 120
` },
];
