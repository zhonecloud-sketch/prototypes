import {HEIGHT, valueNoise, WIDTH} from './geography.mjs';

export function makeRelief(key) {
  const canvas = document.createElement('canvas');
  const width = canvas.width = 900, height = canvas.height = Math.round(width * HEIGHT / WIDTH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return {terrain:'',shade:''};
  const image = ctx.createImageData(width,height);
  const terrainImage = ctx.createImageData(width,height);
  const elevation = new Float32Array(width * height);
  let seed = 0;
  for (const char of String(key)) seed = Math.imul(seed ^ char.codePointAt(0), 31);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ridge = Math.max(0,valueNoise(x*.012,y*.013,seed+12)-.38)*1.8;
      const coarse = valueNoise(x*.032,y*.036,seed);
      const fine = valueNoise(x*.115,y*.125,seed+3);
      const grain = valueNoise(x*.39,y*.42,seed+9);
      const crag = 1 - Math.abs(fine*2-1);
      elevation[y*width+x] = .42*coarse + .09*fine + .029*grain + ridge*(.41*crag + .10*grain);
    }
  }
  for (let y = 1; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const i = y*width+x, current = elevation[i];
      const light = (current - elevation[i-width])*.71 + (current - elevation[i-1])*.49;
      const color = light < 0 ? [247,228,177] : [17,21,20];
      const index = i*4;
      image.data[index] = color[0];
      image.data[index+1] = color[1];
      image.data[index+2] = color[2];
      image.data[index+3] = Math.min(100,Math.abs(light)*810 + 2);
      const latitude = Math.abs(y / height - .5) * 2;
      const altitude = Math.min(1,Math.max(0,current-.28)*2.6);
      const rainfall = valueNoise(x*.012,y*.015,seed+25);
      const snow = Math.min(1,Math.max(0,latitude*.91+altitude*.79-.68)*3.6);
      const sand = Math.min(1,Math.max(0,.58-rainfall+latitude*.30)*1.7);
      const forest = Math.min(1,rainfall*1.3) * (1-altitude*.55);
      const ground = [122-62*forest+58*sand,137-38*forest+18*sand,84-19*forest+12*sand];
      for (let channel=0;channel<3;channel++) {
        terrainImage.data[index+channel] = ground[channel]*(1-snow)+snow*[217,222,214][channel];
      }
      terrainImage.data[index+3] = 255;
    }
  }
  ctx.putImageData(image,0,0);
  const shade = canvas.toDataURL();
  ctx.putImageData(terrainImage,0,0);
  return {shade,terrain:canvas.toDataURL()};
}
