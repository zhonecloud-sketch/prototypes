// Hue and lightness both change across neighbouring courts. The power index,
// flags and owner names provide redundant identification without colour.
export const campaignPalette=[
 '#005ad3','#008942','#e5271f','#9412a4','#eb8700','#008aa5',
 '#4f2c1c','#ec509a','#990022','#8ea300','#373c69','#00cdc4',
 '#ad7135','#513bff','#dbc56f','#986a7f',
 '#80134d','#4a4a00','#00acff','#b67de6','#0e4c41','#ff7e6e'
];
export const campaignColor=id=>campaignPalette[id]??'#f6eac8';
