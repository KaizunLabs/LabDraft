"""Render readable top-to-bottom flowcharts for the v2.0.3 DAA regression."""

from math import atan2, cos, pi, sin
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "tmp" / "pdfs"
OUTPUT.mkdir(parents=True, exist_ok=True)
FONT_PATH = Path("C:/Windows/Fonts/arial.ttf")
FONT_BOLD_PATH = Path("C:/Windows/Fonts/arialbd.ttf")
REGULAR_FONT = str(FONT_PATH) if FONT_PATH.exists() else "DejaVuSans.ttf"
BOLD_FONT = str(FONT_BOLD_PATH) if FONT_BOLD_PATH.exists() else "DejaVuSans-Bold.ttf"
FONT = ImageFont.truetype(REGULAR_FONT, 29)
FONT_BOLD = ImageFont.truetype(BOLD_FONT, 35)
SMALL = ImageFont.truetype(REGULAR_FONT, 24)
INK = "#24302d"
ACCENT = "#b34d34"
FILL = "#f6f1ee"


def centered(draw, bounds, label, font=FONT):
    x1, y1, x2, y2 = bounds
    lines = label.split("\n")
    line_height = 37
    top = (y1 + y2 - line_height * len(lines)) / 2
    for index, line in enumerate(lines):
        width = draw.textbbox((0, 0), line, font=font)[2]
        draw.text(((x1 + x2 - width) / 2, top + index * line_height), line, fill=INK, font=font)


def process(draw, bounds, label):
    draw.rounded_rectangle(bounds, radius=18, fill=FILL, outline=ACCENT, width=4)
    centered(draw, bounds, label)


def decision(draw, bounds, label):
    x1, y1, x2, y2 = bounds
    points = [((x1 + x2) / 2, y1), (x2, (y1 + y2) / 2), ((x1 + x2) / 2, y2), (x1, (y1 + y2) / 2)]
    draw.polygon(points, fill=FILL)
    draw.line(points + [points[0]], fill=ACCENT, width=4, joint="curve")
    centered(draw, bounds, label, SMALL)


def terminal(draw, bounds, label):
    draw.ellipse(bounds, fill=FILL, outline=ACCENT, width=4)
    centered(draw, bounds, label)


def arrow(draw, points, label=None, label_at=None):
    draw.line(points, fill=INK, width=4, joint="curve")
    x1, y1 = points[-2]
    x2, y2 = points[-1]
    angle = atan2(y2 - y1, x2 - x1)
    size = 17
    left = (x2 - size * cos(angle - pi / 6), y2 - size * sin(angle - pi / 6))
    right = (x2 - size * cos(angle + pi / 6), y2 - size * sin(angle + pi / 6))
    draw.polygon([(x2, y2), left, right], fill=INK)
    if label and label_at:
        draw.text(label_at, label, fill=ACCENT, font=SMALL)


def vertical_diagram(filename, title, entry, base_case, base_result, candidate, filter_label, action, recurse, undo, skip):
    """Draw one acyclic main path with a clearly separate backtracking loop."""
    image = Image.new("RGB", (1200, 1040), "white")
    draw = ImageDraw.Draw(image)
    centered(draw, (0, 12, 1200, 70), title, FONT_BOLD)

    entry_box = (400, 95, 800, 180)
    base_box = (390, 215, 810, 345)
    result_box = (865, 230, 1150, 330)
    candidate_box = (390, 390, 810, 520)
    return_box = (50, 405, 335, 505)
    filter_box = (390, 565, 810, 695)
    action_box = (420, 735, 780, 825)
    recurse_box = (420, 855, 780, 945)
    undo_box = (835, 855, 1165, 945)

    process(draw, entry_box, entry)
    decision(draw, base_box, base_case)
    terminal(draw, result_box, base_result)
    decision(draw, candidate_box, candidate)
    terminal(draw, return_box, "Return")
    decision(draw, filter_box, filter_label)
    process(draw, action_box, action)
    process(draw, recurse_box, recurse)
    process(draw, undo_box, undo)

    arrow(draw, [(600, 180), (600, 215)])
    arrow(draw, [(810, 280), (865, 280)], "Yes", (825, 238))
    arrow(draw, [(600, 345), (600, 390)], "No", (615, 352))
    arrow(draw, [(390, 455), (335, 455)], "No", (342, 415))
    arrow(draw, [(600, 520), (600, 565)], "Yes", (615, 527))
    arrow(draw, [(600, 695), (600, 735)], "No", (615, 700))
    arrow(draw, [(600, 825), (600, 855)])
    arrow(draw, [(780, 900), (835, 900)], "Return", (786, 858))

    # Rejected candidates and completed backtracking both rejoin the same
    # candidate decision from the outside, so no connector crosses the main path.
    arrow(draw, [(390, 630), (300, 630), (300, 540), (355, 540), (355, 455), (390, 455)], skip, (65, 590))
    arrow(draw, [(1000, 855), (1000, 760), (905, 760), (905, 545), (845, 545), (845, 455), (810, 455)], "Next candidate", (915, 715))

    path = OUTPUT / filename
    image.save(path, format="PNG")
    print(path)


vertical_diagram(
    "daa-subsets.png",
    "Power set: choose each distinct next value",
    "Record current subset",
    "No candidate left?",
    "Return",
    "Candidate left?",
    "Duplicate at this depth?",
    "Include value in path",
    "Recurse from next index",
    "Remove value (backtrack)",
    "Yes: skip duplicate",
)
vertical_diagram(
    "daa-permutations.png",
    "Permutations: choose each unused distinct value",
    "Enter recursion",
    "Path full?",
    "Store result\nand return",
    "Candidate left?",
    "Used or duplicate?",
    "Mark used and append",
    "Recurse with longer path",
    "Remove, unmark (backtrack)",
    "Yes: skip",
)
vertical_diagram(
    "daa-nqueens.png",
    "N-Queens: test each column and backtrack",
    "Enter row",
    "All rows placed?",
    "Store board\nand return",
    "Column left?",
    "Column unsafe?",
    "Place queen in column",
    "Recurse to next row",
    "Clear queen (backtrack)",
    "Yes: skip",
)
