// Rebuild from the two Blender exports with Node.js and ffmpeg, in that order:
// node tools/pack-characters.mjs path/to/Mio_Animated.glb path/to/Daiyan_Animated.glb
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

function texture(input, name) {
  return execFileSync('ffmpeg', [
    '-v', 'error', '-i', 'pipe:0', '-vf', 'scale=2048:2048:flags=lanczos',
    '-pix_fmt', 'yuvj420p', '-q:v', name.includes('_Head_') ? '2' : '4',
    '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1'
  ], { input, maxBuffer: 16 << 20, windowsHide: true })
}

function pack(path, character) {
  const source = readFileSync(path)
  assert.equal(source.toString('ascii', 0, 4), 'glTF')
  assert.equal(source.readUInt32LE(4), 2)
  const end = 20 + source.readUInt32LE(12)
  const gltf = JSON.parse(source.subarray(20, end))
  const bin = source.subarray(end + 8)
  assert.equal(gltf.buffers.length, 1)
  assert.equal(gltf.buffers[0].byteLength, bin.length)
  assert.equal(gltf.skins[0].name, character + '_Rig')
  assert.equal(gltf.skins[0].joints.length, 22)
  assert.equal(gltf.animations.length, 24)
  const images = new Map(gltf.images.map(image => {
    assert.equal(image.mimeType, 'image/jpeg')
    return [image.bufferView, image.name]
  }))
  assert.equal(images.size, 3)

  // Keep each non-image buffer view byte-for-byte, including joint weights and tracks.
  const chunks = []
  let offset = 0
  gltf.bufferViews.forEach((view, index) => {
    const start = view.byteOffset ?? 0
    const data = bin.subarray(start, start + view.byteLength)
    assert.equal(data.length, view.byteLength)
    const bytes = images.has(index) ? texture(data, images.get(index)) : data
    const padding = Buffer.alloc((-bytes.length) & 3)
    chunks.push(bytes, padding)
    view.byteOffset = offset
    view.byteLength = bytes.length
    offset += bytes.length + padding.length
  })
  gltf.buffers[0].byteLength = offset
  const json = Buffer.from(JSON.stringify(gltf))
  const size = json.length + ((-json.length) & 3)
  const header = Buffer.alloc(28 + size, 0x20)
  source.copy(header, 0, 0, 20)
  header.writeUInt32LE(header.length + offset, 8)
  header.writeUInt32LE(size, 12)
  json.copy(header, 20)
  header.writeUInt32LE(offset, 20 + size)
  header.write('BIN\0', 24 + size)
  const output = new URL('../public/' + character.toLowerCase() + '.glb', import.meta.url)
  writeFileSync(output, Buffer.concat([header, ...chunks]))
  console.log(character, source.length, '->', header.length + offset, 'bytes')
}

assert.equal(process.argv.length, 4, 'Expected paths to Mio_Animated.glb and Daiyan_Animated.glb')
pack(process.argv[2], 'Mio')
pack(process.argv[3], 'Daiyan')
