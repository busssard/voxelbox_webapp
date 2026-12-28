// Python examples for the code window and for learn.html, from easy to hard. Every program here runs in tests/python.mjs.
// answer: one way to solve the task on the learning page.
export const EXAMPLES = [
  { id: 'lamp', name: 'One lamp', code: `# x to the right, y down, z to the back
def voxel(x, y, z, t):
    if x == 10 and y == 10 and z == 0:
        return 255, 0, 0
`, answer: `def voxel(x, y, z, t):
    if x == 19 and y == 19 and z == 19:
        return 255, 0, 0
` },
  { id: 'floor', name: 'A floor', code: `# y is 19 at the very bottom
def voxel(x, y, z, t):
    if y == 19:
        return 0, 80, 255
`, answer: `def voxel(x, y, z, t):
    if y == 19:
        return 0, 80, 255
    if y == 0:
        return 255, 120, 0
` },
  { id: 'colours', name: 'All the colours', code: `# more red to the right, more green further down,
# more blue further back
def voxel(x, y, z, t):
    return x * 13, y * 13, z * 13
`, answer: `def voxel(x, y, z, t):
    return 247 - x * 13, y * 13, z * 13
` },
  { id: 'wall', name: 'A wall that moves', code: `# t is the time in seconds, so the wall moves
def voxel(x, y, z, t):
    wall = int(t * 5) % 20
    if x == wall:
        return 255, 160, 0
`, answer: `def voxel(x, y, z, t):
    floor = int(t * 10) % 20
    if y == floor:
        return 255, 160, 0
` },
  { id: 'ball', name: 'A ball', code: `# all lamps closer than 7 to the middle
def voxel(x, y, z, t):
    d = distance(x, y, z, 9.5, 9.5, 9.5)
    if d < 7:
        return 255, 40, 120
`, answer: `def voxel(x, y, z, t):
    d = distance(x, y, z, 9.5, 9.5, 9.5)
    if d < 3:
        return 255, 200, 0
    if d > 7 and d < 8:
        return 60, 0, 120
` },
  { id: 'breathe', name: 'A ball that breathes', code: `# sin() swings, so the size swings too
def voxel(x, y, z, t):
    size = 6 + 3 * sin(t * 2)
    d = distance(x, y, z, 9.5, 9.5, 9.5)
    if d < size:
        return rainbow(d / 12 + t / 10)
`, answer: `def voxel(x, y, z, t):
    middle = 9.5 + 5 * sin(t * 2)
    d = distance(x, y, z, 9.5, middle, 9.5)
    if d < 4:
        return rainbow(d / 12 + t / 10)
` },
  { id: 'sea', name: 'The sea', code: `# two waves on top of each other
def voxel(x, y, z, t):
    height = 9 + 3 * sin(x * 0.5 + t * 2) + 2 * cos(z * 0.5 + t)
    if abs(y - height) < 1:
        return 120, 220, 255
    if y > height:
        return 0, 40, 130
`, answer: `def voxel(x, y, z, t):
    height = 9 + 5 * sin(x * 0.5 + t * 4) + 3 * cos(z * 0.5 + t * 2)
    if abs(y - height) < 1:
        return 200, 255, 230
    if y > height:
        return 0, 60, 70
` },
  { id: 'spiral', name: 'A double spiral', code: `# two balls per level, opposite each other
def voxel(x, y, z, t):
    angle = y * 0.4 + t * 2
    a = 6 * cos(angle)
    b = 6 * sin(angle)
    if distance(x, y, z, 9.5 + a, y, 9.5 + b) < 2.2:
        return 255, 90, 0
    if distance(x, y, z, 9.5 - a, y, 9.5 - b) < 2.2:
        return 0, 130, 255
`, answer: `def voxel(x, y, z, t):
    angle = y * 0.4 + t * 2
    size = y * 0.4
    a = size * cos(angle)
    b = size * sin(angle)
    if distance(x, y, z, 9.5 + a, y, 9.5 + b) < 2.2:
        return 255, 90, 0
    if distance(x, y, z, 9.5 - a, y, 9.5 - b) < 2.2:
        return 0, 130, 255
` },
  { id: 'snow', name: 'Snow', code: `# 80 flakes, each with a place and a speed
flakes = []
for i in range(80):
    x = randint(0, 19)
    y = randint(0, 19)
    z = randint(0, 19)
    speed = 2 + random() * 4
    flakes.append((x, y, z, speed))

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
`, answer: `bubbles = []
for i in range(80):
    x = randint(0, 19)
    y = randint(0, 19)
    z = randint(0, 19)
    speed = 2 + random() * 4
    bubbles.append((x, y, z, speed))

lit = set()

def frame(t):
    lit.clear()
    for x, y, z, speed in bubbles:
        lit.add((x, int(y - speed * t) % 20, z))

def voxel(x, y, z, t):
    if (x, y, z) in lit:
        return 0, 255, 200
` },
];
