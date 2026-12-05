import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, quantize, dedup } from '@gltf-transform/functions';
import fs from 'fs';
const [,, inp, texdir, out] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const d = await io.read(inp); const r = d.getRoot();
d.createExtension(EXTTextureWebP).setRequired(true);
for (const t of r.listTextures()) t.dispose();
for (const m of r.listMaterials()) {
  const code = m.getName(); // f014_body
  const f = `${texdir}/${code}_color.webp`;
  m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setEmissiveTexture(null); m.setOcclusionTexture(null);
  m.setEmissiveFactor([0,0,0]); m.setMetallicFactor(0); m.setRoughnessFactor(0.75); m.setBaseColorFactor([1,1,1,1]);
  if (fs.existsSync(f)) {
    const t = d.createTexture(code).setImage(fs.readFileSync(f)).setMimeType('image/webp');
    m.setBaseColorTexture(t);
  }
  if (/opacity/.test(code)) { m.setAlphaMode('MASK'); m.setAlphaCutoff(0.42); m.setDoubleSided(true); } else m.setAlphaMode('OPAQUE');
}
for (const mesh of r.listMeshes()) for (const p of mesh.listPrimitives()) { const c = p.getAttribute('COLOR_0'); if (c) { p.setAttribute('COLOR_0', null); c.dispose(); } }
for (const a of r.listAnimations()) a.dispose();
await d.transform(dedup(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8 }));
await io.write(out, d);
console.log(out, fs.statSync(out).size);
