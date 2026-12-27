const fs=require('node:fs')
const {buildSync}=require('esbuild')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8')
const bundle=buildSync({absWorkingDir:__dirname,entryPoints:['src/main.mjs'],bundle:true,format:'iife',platform:'browser',minify:true,
  legalComments:'none',write:false,target:'es2021'}).outputFiles[0].text
const page=read('src/layout.html').replace('/*styles*/',()=>read('src/screen.css'))
  .replace('SOUND_FILE',()=>fs.readFileSync('src/match.mp3').toString('base64'))
  .replace('SECOND_TRACK',()=>fs.readFileSync('src/view.mp3').toString('base64'))
  .replace('/*script*/',()=>bundle.replaceAll('</script','<\\/script'))
  .replace('<!--license-->',()=>'<!--\n'+read('../lib/three/LICENSE')+'-->')
fs.writeFileSync('index.html',page)
