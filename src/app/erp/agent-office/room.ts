// The local MZ MEDIA office artwork. No local records or desktop credentials.
export const xy = [
  [103, 69],
  [297, 69],
  [103, 129],
] as const;
export function paint(
  ctx: CanvasRenderingContext2D,
  frame: number,
  selected: number,
) {
  const colors = ["#4896ff", "#20ba92", "#ed853d"],
    dark = "#20344b",
    white = "#fffbea",
    wood = "#bd7955";
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(x | 0, y | 0, w, h);
  }
  function tile(
    x: number,
    y: number,
    w: number,
    h: number,
    c: string,
    b = dark,
  ) {
    rect(x, y, w, h, b);
    rect(x + 1, y + 1, w - 2, h - 2, c);
  }
  function plant(x: number, y: number, n = 1) {
    rect(x - 10, y, 20, 2, "#b18c77");
    for (let k = -1; k <= 1; k++) {
      const h = 11 + n * 6 - Math.abs(k) * 6;
      rect(x + k * 3, y - h, 2, h, "#326457");
      rect(x + k * 5 - 3, y - h - 5, 7, 9, "#276352");
      rect(x + k * 5 - 2, y - h - 6, 5, 8, k ? "#48a46f" : "#72c977");
      rect(x + k * 5 - 2, y - h - 6, 2, 5, "#9bdd7c");
    }
    tile(x - 6, y - 8, 13, 10, "#efe3cf");
    rect(x - 4, y - 5, 4, 6, "#fff9e7");
    tile(x - 7, y - 9, 15, 4, "#ffbc74");
  }
  function face(x: number, y: number, i: number, blink: boolean) {
    const h = ["#24314a", "#794033", "#443355", "#2b4857"][i % 4],
      skin = ["#f4b887", "#ffc699", "#ffcca2", "#d99670"][i % 4];
    rect(x - 8, y + 3, 17, 14, dark);
    rect(x - 6, y, 13, 19, dark);
    rect(x - 7, y + 3, 15, 12, h);
    rect(x - 5, y + 1, 11, 17, h);
    if (i == 1 || i == 2) {
      rect(x - 9, y + 8, 17, 11, h);
      rect(x - 6, y - 2, 8, 4, h);
    }
    rect(x - 5, y + 7, 11, 8, skin);
    rect(x - 3, y + 15, 7, 2, skin);
    rect(x - 6, y + 6, 6, 3, h);
    rect(x - 2, y + 5, 4, 2, h);
    rect(x - 4, y + 3, 6, 1, "#ffffff42");
    for (const j of [-3, 3]) {
      rect(x + j, y + 10, 2, blink ? 1 : 3, dark);
      if (!i) {
        rect(x + j - 1, y + 9, 4, 1, dark);
        rect(x + j - 1, y + 13, 4, 1, dark);
      }
    }
    rect(x, y + 14, 2, 1, "#af6359");
    rect(x - 8, y + 9, 3, 5, colors[i]);
    rect(x + 6, y + 9, 3, 5, colors[i]);
    rect(x - 6, y + 17, 13, 8, colors[i]);
    rect(x - 2, y + 17, 5, 2, white);
    rect(x - 8, y + 20, 3, 6, colors[i]);
    rect(x + 6, y + 20, 3, 6, colors[i]);
  }

  rect(0, 0, 400, 177, "#f1c897");
  for (let y = 48; y < 177; y += 8) {
    rect(0, y, 400, 1, "#deb081");
    for (let x = y % 16 ? 0 : 20; x < 400; x += 40) {
      rect(x, y, 1, 8, "#dba77b");
      rect(x + 5, y + 4, 14, 1, "#eaba87");
      rect(x + 25, y + 2, 8, 1, "#ffdaa4");
    }
  }
  rect(0, 0, 400, 48, "#b2cbd0");
  rect(0, 0, 400, 4, "#638295");
  rect(0, 4, 400, 3, "#94afbd");
  rect(0, 43, 400, 5, "#7392a2");
  rect(0, 48, 400, 3, "#cca07e");
  for (const x of [47, 129, 224, 306]) {
    tile(x, 8, 48, 32, "#ecfff8");
    rect(x + 3, 11, 42, 26, "#8fd9f4");
    rect(x + 5, 17, 16, 3, white);
    rect(x + 10, 15, 7, 2, white);
    for (let k = 0; k < 7; k++) {
      const h = 7 + ((x + k * 3) % 10);
      rect(x + 3 + k * 6, 37 - h, 6, h, "#65adcd");
      rect(x + 4 + k * 6, 39 - h, 2, 2, "#def2ef");
    }
    rect(x + 23, 9, 2, 30, white);
    rect(x + 1, 23, 46, 2, white);
    tile(x - 2, 38, 52, 4, "#ecf6f4", "#658393");
  }
  tile(180, 10, 40, 27, dark);
  ctx.fillStyle = "#69ebbe";
  ctx.font = "bold 15px monospace";
  ctx.fillText("mz", 191, 29);
  for (const x of [6, 363]) {
    tile(x, 14, 31, 39, wood);
    for (let j = 0; j < 3; j++) {
      rect(x + 2, 16 + j * 12, 27, 10, "#624958");
      for (let k = 0; k < 6; k++) {
        const h = 5 + ((k + j) % 5);
        rect(
          x + 3 + k * 4,
          26 + j * 12 - h,
          3,
          h,
          ["#edd698", "#e98060", "#8fddd2", "#e4eafa"][k % 4],
        );
      }
    }
  }
  for (const x of [18, 380]) {
    plant(x, 79, 2);
    plant(x, 159, 3);
  }
  for (const [x, y] of xy) {
    tile(x - 54, y + 8, 108, 32, "#7cb4b8", "#427687");
    tile(
      x - 51,
      y + 10,
      102,
      28,
      y < 120 ? "#9bd4c8" : x === 103 ? "#f3bd76" : "#c2b5e9",
      "#e2f1cf",
    );
    for (let j = 0; j < 10; j++) rect(x - 47 + 10 * j, y + 35, 4, 1, "#60a4a5");
  }
  for (const x of [178]) {
    const y = 80;
    tile(x, y, 44, 19, wood);
    rect(x + 1, y + 1, 42, 4, "#ffe1a3");
    for (let j = 0; j < 6; j++)
      tile(
        x + 3 + j * 6,
        y + 6,
        6,
        12,
        ["#f78e61", "#64b1d7", "#ffd367"][j % 3],
      );
    plant(x + 7, y, 0);
    tile(x + 20, y - 6, 19, 6, "#e2f4f5");
    rect(x + 22, y - 4, 13, 1, "#7f94aa");
  }
  ctx.save();
  ctx.translate(86, 6);
  for (let i = 0; i < 3; i++)
    rect(201 + i * 4, 136 - i * 5 - (frame % 4), 2, 2, "#fff2d4");
  ctx.restore();
  for (let i = 0; i < xy.length; i++) {
    const [x, y] = xy[i],
      active = i === selected;
    rect(x - 41, y + 27, 87, 4, "#689196");
    tile(x - 12, y + 3, 25, 26, "#435d74");
    rect(x - 9, y + 4, 19, 3, colors[i]);
    const dy = active && frame % 4 < 2 ? 1 : 0;
    face(x, y + dy, i, frame % 29 === i);
    tile(x - 42, y + 24, 5, 8, wood);
    tile(x + 39, y + 24, 5, 8, wood);
    tile(x - 46, y + 21, 94, 8, "#bb7658");
    rect(x - 45, y + 22, 92, 3, "#ffe0a9");
    rect(x - 43, y + 26, 87, 1, "#d78e5e");
    tile(x - 22, y + 16, 20, 8, "#b9ccdb");
    for (let k = 0; k < 5; k++) rect(x - 20 + k * 3, y + 19, 2, 2, "#567191");
    rect(x - 8 + dy, y + 19, 5, 3, "#ffcf9d");
    tile(x + 8, y + 5, 25, 16, dark);
    rect(x + 10, y + 7, 21, 12, "#41516b");
    rect(x + 19, y + 18, 4, 4, dark);
    rect(x + 15, y + 22, 12, 1, dark);
    for (let k = 0; k < 3; k++)
      rect(
        x + 12,
        y + 9 + 3 * k,
        active ? ((frame * 3 + k * 7) % 13) + 3 : 12 - k * 3,
        1,
        k == 1 ? white : colors[i],
      );
    tile(x - 34, y + 15, 7, 8, white);
    rect(x - 33, y + 17, 5, 4, colors[i]);
    rect(x - 30, y + 11 - dy, 1, 3, white);
    if (i % 2) plant(x + 42, y + 21, 0);
    else {
      tile(x + 36, y + 17, 9, 6, "#79bad4");
      rect(x + 36, y + 18, 8, 2, white);
    }
  }
  ctx.save();
  ctx.translate(86, 6);
  rect(184, 152, 32, 3, "#c69068");
  rect(190, 143, 19, 9, "#d58042");
  rect(192, 141, 14, 2, "#eea34d");
  rect(186, 142, 12, 9, "#f8b95e");
  rect(186, 139, 3, 4, "#d67d45");
  rect(195, 139, 3, 4, "#d67d45");
  rect(187, 146, 3, 1, dark);
  rect(194, 146, 3, 1, dark);
  rect(209, 146 + (frame % 3), 5, 3, "#995234");
  ctx.restore();
}
