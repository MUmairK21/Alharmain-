
from pathlib import Path

from PyInstaller.utils.hooks import collect_all

PROJECT_DIR = Path(SPECPATH)

datas = []
binaries = []
hiddenimports = []

packages = [
    "django",
    "rest_framework",
    "corsheaders",
    "rest_framework_simplejwt",
    "waitress",
    "apps",
    "config",
]

for package in packages:
    package_datas, package_binaries, package_hiddenimports = collect_all(package)

    datas += package_datas
    binaries += package_binaries
    hiddenimports += package_hiddenimports

a = Analysis(
    [str(PROJECT_DIR / "run_desktop.py")],
    pathex=[str(PROJECT_DIR)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="AlHarmainBackend",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="AlHarmainBackend",
)
