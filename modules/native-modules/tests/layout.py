"""Build modules first, change the private host layouts, then run those binaries."""
import os
from pathlib import Path
from shutil import copyfile, copytree
from subprocess import run
from tempfile import TemporaryDirectory

tests = Path(__file__).resolve().parent
root = tests.parents[2]
math = root / 'stdlib/math'
dial = root / 'examples/02. Extensible Editor'


def change(path, marker):
    source = path.read_text()
    assert source.count(marker) == 1, marker
    pad = '\n    pub guard: [u64;31] = [123;31]\n'
    path.write_text(source.replace(marker, marker + pad))


def verify(host):
    packages = host / 'packages'
    stage = dial / 'build/module/workspace'
    copytree(stage / 'packages', packages)
    for name in ['workspace.blood', 'package.lock']:
        copyfile(stage / name, host / name)
    for name, package, key in [('math', math, 'heme.math'), ('dial', dial, 'dial_module')]:
        copyfile(package / f'build/module/{key}.hemod', host / f'{name}.hemod')
    if os.environ.get('HEME_LEGACY_DIAL'):
        copyfile(os.environ['HEME_LEGACY_DIAL'], host / 'legacy.hemod')
    engine = packages / 'heme/sources'
    editor = packages / 'heme.editor/sources'
    change(engine / 'runtime/session.blood', '    pub sdk: heme.sdk.Api')
    change(engine / 'schema/nodes.blood', 'pub struct Registry {')
    change(engine / 'schema/nodes.blood', '    pub frame: heme.runtime.Frame')
    # CatalogAccess and PanelAccess form the public, negotiated prefix.
    change(editor / 'catalog_types.blood', '    pub panel_access: Option<PanelAccess> = .None')
    change(editor / 'state.blood', '    pub access: Option<EditorAccess> = .None')
    change(packages / 'heme.modules/sources/registration.blood', '    pub accept: fn(mut Registration,str,str,[heme.schema.NodeType],[heme.schema.Type])')
    copyfile(tests / 'changed_host.blood.in', packages / 'dial_module/sources/main.blood')
    manifest = packages / 'dial_module/package.blood'
    manifest.write_text(manifest.read_text().replace('dial_module.entry','dial_module.main'))
    run(['blood','pkg','lock'],cwd=host,check=True)
    run(['blood','build','dial_module.main','--dev','--export-rt','-o',str(host / 'verify')],cwd=host,check=True)
    run([str(host / 'verify')],cwd=host,check=True)


if __name__ == '__main__':
    # Match the launcher when invoking Blood directly in the changed host.
    clang = Path('/opt/homebrew/opt/llvm@19/bin/clang')
    if clang.exists():
        os.environ.setdefault('BLOOD_CC', str(clang))
    os.environ.setdefault('SDKROOT','/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
    for package in [math, dial]:
        run(['./heme','module',str(package)],cwd=root,check=True)
    with TemporaryDirectory(dir=root / 'build', ignore_cleanup_errors=True) as directory:
        verify(Path(directory))
