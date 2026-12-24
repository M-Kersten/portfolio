# Lighter versions of the toy globe, each with one thing taken away, to find out
# which of them a phone's viewer trips over. And a cube, which should always open:
# if that closes too, it isn't the globe.
#   python variants.py <globe-ar.usdz> <folder>      (needs usd-core)
import os
import sys
import tempfile
import zipfile

from pxr import Sdf, Usd, UsdGeom, UsdUtils

src, to = map(os.path.abspath, sys.argv[1:3])
os.makedirs(to, exist_ok=True)


def pack(name, change):
    with tempfile.TemporaryDirectory() as d:
        zipfile.ZipFile(src).extractall(d)
        root = os.path.join(d, zipfile.ZipFile(src).namelist()[0])
        stage = Usd.Stage.Open(root)
        change(stage)
        stage.GetRootLayer().Save()
        assert UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(root), os.path.join(to, name + '.usdz'))


def moving(stage):
    for prim in stage.Traverse():
        for a in prim.GetAttributes():
            if a.GetNumTimeSamples():
                yield prim, a


def still(stage):
    for _, a in list(moving(stage)):
        a.Set(a.Get(0))
        for t in a.GetTimeSamples():
            a.ClearAtTime(t)
    for k in ('startTimeCode', 'endTimeCode'):
        stage.GetRootLayer().pseudoRoot.ClearInfo(k)


def big(stage):  # nothing that's as good as gone while it waits its turn
    for prim, a in list(moving(stage)):
        if a.GetName() != 'xformOp:scale':
            continue
        for t in a.GetTimeSamples():
            a.Set(type(a.Get(t))(*[max(v, 0.05) for v in a.Get(t)]), t)
        a.Set(type(a.Get(0))(1, 1, 1))


def short(stage, end=240):
    for _, a in list(moving(stage)):
        for t in a.GetTimeSamples():
            if t > end:
                a.ClearAtTime(t)
    stage.SetEndTimeCode(end)


def cube():
    f = os.path.join(tempfile.mkdtemp(), 'cube.usdc')
    s = Usd.Stage.CreateNew(f)
    UsdGeom.SetStageUpAxis(s, 'Y')
    UsdGeom.SetStageMetersPerUnit(s, 1)
    r = UsdGeom.Xform.Define(s, '/Cube')
    s.SetDefaultPrim(r.GetPrim())
    UsdGeom.Cube.Define(s, '/Cube/It').CreateSizeAttr(0.2)
    s.Save()
    assert UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(f), os.path.join(to, 'a-cube.usdz'))


cube()
pack('b-still', still)
pack('c-big', big)
pack('d-short', short)
