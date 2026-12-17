// npm run offline — bundle the full game for file://, including the portrait viewer.
import {build} from 'esbuild'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {extname,join,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(join(root,file),'utf8')
const media={
  '.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml',
  '.glb':'model/gltf-binary','.mp3':'audio/mpeg','.mp4':'video/mp4','.json':'application/json'
}
const assets={}
for(const file of readdirSync(join(root,'public'),{recursive:true})){
  const mime=media[extname(file)]
  if(!mime||file==='mashiro.glb')continue
  const bytes=readFileSync(join(root,'public',file))
  assets[file.split(sep).join('/')]='data:'+mime+';base64,'+bytes.toString('base64')
}
for(const file of ['mio.glb','daiyan.glb','heroCamera.glb','mashiro-sheet.png','seal.svg',
  'sound.json','sound.mp3','video/ending.mp4','video/bad-ending.mp4',...['menu','ch1','ch2','ch3','ch4','battle','ending'].map(name=>'audio/'+name+'.mp3')]){
  if(!assets[file])throw new Error('Missing public/'+file)
}

// Share the same embedded image bytes between CSS, WebGL and mobile styles.
const backgrounds=new Map()
const css=read('src/style.css').replace(/url\(\s*['"]?\.?\/([^'")]+)['"]?\s*\)/g,(_,name)=>{
  if(!assets[name])throw new Error('Missing CSS image '+name)
  if(!backgrounds.has(name))backgrounds.set(name,'--rain-bg-'+backgrounds.size)
  return 'var('+backgrounds.get(name)+')'
})
// Large inline PNGs exceed the browser's custom property size limit.
// Keep the bytes in the document, with short object URLs for CSS.
const init=`{
  for(const [file,prop] of ${JSON.stringify([...backgrounds])}){
    const [header,body]=rainAssets[file].split(',')
    const raw=atob(body),bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    const url=URL.createObjectURL(new Blob([bytes],{type:header.slice(5,header.indexOf(';'))}))
    document.documentElement.style.setProperty(prop,'url("'+url+'")')
  }
}`

const {outputFiles:[js]}=await build({
  absWorkingDir:root,entryPoints:['src/main.js'],bundle:true,minify:true,write:false,
  format:'iife',define:{'import.meta.env':'{"BASE_URL":"./","DEV":false}'}
})
const html=read('index.html')
  .replaceAll('./seal.svg',assets['seal.svg'])
  .replace('<link rel="stylesheet" href="./src/style.css">',()=>`<style>${css}</style>`)
  .replace('<script type="module" src="./src/main.js"></script>',()=>`
<script>globalThis.rainAssets=${JSON.stringify(assets)}
${init}</script>
<script>/* ${read('THREE-LICENSE.txt')} */
${js.text.replace(/<\/script/gi,'<\\/script')}</script>`)
if(!html.includes('globalThis.rainAssets=')||html.includes('./src/'))throw new Error('Unbundled entry in index.html')
const output=join(root,'雨葬.html')
writeFileSync(output,html)
console.log(output, (Buffer.byteLength(html)/1048576).toFixed(1)+' MiB',Object.keys(assets).length+' assets')
