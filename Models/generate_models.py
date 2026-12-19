#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
从 Cocos 工程 ModelFactory.ts 的几何体组合，导出可编辑的 OBJ 模型文件。

每个模型生成同名 .obj + .mtl，材质颜色对齐 builtin-unlit 的 mainColor。
坐标系 Y-up（与 Cocos Creator / Blender 一致），可被 Blender、3ds Max、Maya、
Cinema4D 等任意 3D 软件直接打开编辑。

用法：python3 generate_models.py
"""
import math, os

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
SEG = 12  # 圆柱/圆锥分段数


class Builder:
    def __init__(self):
        self.verts = []   # [(x, y, z), ...]
        self.faces = []   # [(material_name, [idx, ...]), ...]
        self.mats = {}    # name -> (r, g, b) 取值 0~1

    def _mat(self, color):
        r, g, b = color
        name = 'c_%d_%d_%d' % (r, g, b)
        self.mats[name] = (r / 255.0, g / 255.0, b / 255.0)
        return name

    def _xform(self, p, pos, rot, scale):
        x, y, z = p
        sx, sy, sz = scale
        x, y, z = x * sx, y * sy, z * sz
        rx, ry, rz = rot  # 角度（度）
        if rx:
            a = math.radians(rx); c, s = math.cos(a), math.sin(a); y, z = y * c - z * s, y * s + z * c
        if ry:
            a = math.radians(ry); c, s = math.cos(a), math.sin(a); x, z = x * c + z * s, -x * s + z * c
        if rz:
            a = math.radians(rz); c, s = math.cos(a), math.sin(a); x, y = x * c - y * s, x * s + y * c
        px, py, pz = pos
        return (x + px, y + py, z + pz)

    def _add(self, raw_v, raw_f, color, pos, rot, scale):
        mat = self._mat(color)
        base = len(self.verts)
        for p in raw_v:
            self.verts.append(self._xform(p, pos, rot, scale))
        for f in raw_f:
            # OBJ 面索引从 1 开始（0 表示倒数，非法），故 +1
            self.faces.append((mat, [base + i + 1 for i in f]))

    def box(self, w, h, l, color, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        x, y, z = w / 2, h / 2, l / 2
        v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z),
             (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
        f = [(4, 5, 6, 7), (1, 0, 3, 2), (5, 1, 2, 6),
             (0, 4, 7, 3), (7, 6, 2, 3), (0, 1, 5, 4)]
        self._add(v, f, color, pos, rot, scale)

    def sphere(self, r, color, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), seg=None, rings=None):
        seg = seg or SEG
        rings = rings or max(6, seg // 2)
        v = []
        for i in range(rings + 1):
            phi = math.pi * i / rings
            for j in range(seg):
                th = 2 * math.pi * j / seg
                v.append((r * math.sin(phi) * math.cos(th),
                          r * math.cos(phi),
                          r * math.sin(phi) * math.sin(th)))
        f = []
        for i in range(rings):
            for j in range(seg):
                a = i * seg + j
                b = i * seg + (j + 1) % seg
                c = (i + 1) * seg + (j + 1) % seg
                d = (i + 1) * seg + j
                f.append((a, b, c, d))
        self._add(v, f, color, pos, rot, scale)

    def cylinder(self, r, h, color, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), seg=None):
        seg = seg or SEG
        v = []
        for j in range(seg):
            th = 2 * math.pi * j / seg
            x, z = r * math.cos(th), r * math.sin(th)
            v.append((x, -h / 2, z)); v.append((x, h / 2, z))
        f = []
        for j in range(seg):
            b0, t0 = 2 * j, 2 * j + 1
            b1, t1 = 2 * ((j + 1) % seg), 2 * ((j + 1) % seg) + 1
            f.append((b0, b1, t1, t0))
        cb = len(v); v.append((0, -h / 2, 0))
        ct = len(v); v.append((0, h / 2, 0))
        for j in range(seg):
            f.append((cb, 2 * ((j + 1) % seg), 2 * j))
            f.append((ct, 2 * j + 1, 2 * ((j + 1) % seg) + 1))
        self._add(v, f, color, pos, rot, scale)

    def cone(self, r, h, color, pos=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), seg=None):
        seg = seg or SEG
        v = []
        for j in range(seg):
            th = 2 * math.pi * j / seg
            v.append((r * math.cos(th), -h / 2, r * math.sin(th)))
        apex = len(v); v.append((0, h / 2, 0))
        cb = len(v); v.append((0, -h / 2, 0))
        f = []
        for j in range(seg):
            f.append((j, (j + 1) % seg, apex))
            f.append((cb, (j + 1) % seg, j))
        self._add(v, f, color, pos, rot, scale)

    def save(self, name):
        obj_path = os.path.join(OUT_DIR, name + '.obj')
        mtl_path = os.path.join(OUT_DIR, name + '.mtl')
        with open(obj_path, 'w', encoding='utf-8') as f:
            f.write('# %s.obj - 由 generate_models.py 从 ModelFactory.ts 导出\n' % name)
            f.write('mtllib %s.mtl\n' % name)
            f.write('o %s\n' % name)
            for (x, y, z) in self.verts:
                f.write('v %.5f %.5f %.5f\n' % (x, y, z))
            cur = None
            for mat, idx in self.faces:
                if mat != cur:
                    f.write('usemtl %s\n' % mat); cur = mat
                f.write('f ' + ' '.join('%d' % i for i in idx) + '\n')
        with open(mtl_path, 'w', encoding='utf-8') as f:
            f.write('# %s.mtl - 材质颜色对齐 Cocos builtin-unlit mainColor\n' % name)
            for m, (r, g, b) in self.mats.items():
                f.write('newmtl %s\n' % m)
                f.write('Ka %.4f %.4f %.4f\n' % (r * 0.3, g * 0.3, b * 0.3))
                f.write('Kd %.4f %.4f %.4f\n' % (r, g, b))
                f.write('Ks 0.2 0.2 0.2\n')
                f.write('Ns 16\n\n')
        return len(self.verts), len(self.faces)


STEM = (54, 138, 62)


def build_sunflower():
    b = Builder()
    b.cylinder(0.07, 0.75, STEM, pos=(0, 0.38, 0))
    for i in range(8):
        a = i / 8 * math.pi * 2
        b.sphere(0.2, (255, 208, 56), pos=(math.cos(a) * 0.33, 0.88, math.sin(a) * 0.33), seg=8, rings=5)
    b.sphere(0.26, (122, 78, 34), pos=(0, 0.9, 0))
    b.sphere(0.055, (30, 30, 30), pos=(-0.11, 0.94, 0.22), seg=8, rings=5)
    b.sphere(0.055, (30, 30, 30), pos=(0.11, 0.94, 0.22), seg=8, rings=5)
    return b.save('sunflower')


def build_peashooter():
    b = Builder()
    b.cylinder(0.08, 0.6, STEM, pos=(0, 0.3, 0))
    b.box(0.42, 0.06, 0.2, (64, 156, 70), pos=(-0.22, 0.28, 0))
    b.box(0.42, 0.06, 0.2, (64, 156, 70), pos=(0.22, 0.28, 0))
    b.sphere(0.36, (78, 186, 82), pos=(0, 0.75, 0))
    b.cylinder(0.13, 0.5, (58, 150, 66), pos=(0.38, 0.75, 0), rot=(0, 0, -90))
    b.sphere(0.05, (25, 25, 25), pos=(0.18, 0.83, 0.20), seg=8, rings=5)
    b.sphere(0.05, (25, 25, 25), pos=(0.18, 0.83, -0.20), seg=8, rings=5)
    return b.save('peashooter')


def build_wallnut():
    b = Builder()
    b.sphere(0.46, (168, 112, 64), pos=(0, 0.45, 0), scale=(0.85, 1.15, 0.8))
    b.sphere(0.06, (35, 28, 22), pos=(-0.15, 0.55, 0.36), seg=8, rings=5)
    b.sphere(0.06, (35, 28, 22), pos=(0.15, 0.55, 0.36), seg=8, rings=5)
    b.box(0.28, 0.04, 0.04, (70, 45, 30), pos=(0, 0.32, 0.38))
    return b.save('wallnut')


def _zombie_base():
    b = Builder()
    shirt = (96, 104, 122)
    skin = (176, 196, 158)
    b.box(0.22, 0.6, 0.24, (70, 74, 92), pos=(-0.15, 0.3, 0))
    b.box(0.22, 0.6, 0.24, (70, 74, 92), pos=(0.15, 0.3, 0))
    b.box(0.62, 0.72, 0.36, shirt, pos=(0, 0.95, 0))
    b.box(0.6, 0.16, 0.16, skin, pos=(-0.45, 1.05, 0.26))
    b.box(0.6, 0.16, 0.16, skin, pos=(-0.45, 1.05, -0.26))
    b.sphere(0.3, skin, pos=(0, 1.6, 0))
    b.sphere(0.055, (25, 25, 30), pos=(-0.13, 1.64, 0.25), seg=8, rings=5)
    b.sphere(0.055, (25, 25, 30), pos=(0.05, 1.64, 0.27), seg=8, rings=5)
    return b


def build_zombie_basic():
    return _zombie_base().save('zombie_basic')


def build_zombie_cone():
    b = _zombie_base()
    b.cone(0.3, 0.55, (230, 138, 52), pos=(0, 2.05, 0))
    return b.save('zombie_cone')


def build_zombie_bucket():
    b = _zombie_base()
    b.cylinder(0.31, 0.5, (162, 168, 176), pos=(0, 2.0, 0))
    b.cylinder(0.33, 0.07, (126, 132, 140), pos=(0, 2.26, 0))
    return b.save('zombie_bucket')


def build_pea():
    b = Builder()
    b.sphere(0.16, (92, 220, 88), seg=10, rings=6)
    return b.save('pea')


def build_sun():
    b = Builder()
    b.sphere(0.34, (255, 224, 78))
    for i in range(6):
        a = i / 6 * math.pi * 2
        b.box(0.12, 0.34, 0.12, (255, 196, 46),
              pos=(math.cos(a) * 0.42, math.sin(a) * 0.42, 0),
              rot=(0, 0, -(a * 180 / math.pi)))
    return b.save('sun')


def build_lawn():
    """整块草坪：土壤底座 + 5×9 深浅格子 + 左侧房子（与 createLawn 一致）。"""
    b = Builder()
    COLS, ROWS, CELL = 9, 5, 1.35
    LAWN_LEFT, LAWN_BACK = -COLS * CELL / 2, -ROWS * CELL / 2
    col_to_x = lambda c: LAWN_LEFT + CELL * (c + 0.5)
    row_to_z = lambda r: LAWN_BACK + CELL * (r + 0.5)
    b.box(COLS * CELL + 0.9, 0.5, ROWS * CELL + 0.9, (92, 66, 42), pos=(0, -0.35, 0))
    dark, light = (76, 150, 68), (92, 170, 78)
    for r in range(ROWS):
        for c in range(COLS):
            color = dark if (r + c) % 2 == 0 else light
            b.box(CELL * 0.98, 0.12, CELL * 0.98, color, pos=(col_to_x(c), -0.02, row_to_z(r)))
    b.box(0.6, 1.8, ROWS * CELL + 1.2, (120, 86, 60), pos=(-COLS * CELL / 2 - 0.9, 0.7, 0))
    return b.save('lawn')


if __name__ == '__main__':
    jobs = [
        ('向日葵 sunflower', build_sunflower),
        ('豌豆射手 peashooter', build_peashooter),
        ('坚果墙 wallnut', build_wallnut),
        ('普通僵尸 zombie_basic', build_zombie_basic),
        ('路障僵尸 zombie_cone', build_zombie_cone),
        ('铁桶僵尸 zombie_bucket', build_zombie_bucket),
        ('豌豆 pea', build_pea),
        ('阳光 sun', build_sun),
        ('草坪 lawn', build_lawn),
    ]
    print('导出目录:', OUT_DIR)
    for label, fn in jobs:
        v, f = fn()
        print('  %-24s 顶点 %4d  面 %4d' % (label, v, f))
    print('完成。共 OBJ 文件:', len([x for x in os.listdir(OUT_DIR) if x.endswith('.obj')]))
