// Lettering for the contact sheets. These frames are art direction studies.
const paths={
  sound:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
  list:'M2 6H22M2 12H22M2 18H15',
  pause:'M9 6V18M15 6V18',
  back:'M6 6V18M18 6L9 12L18 18Z',
  next:'M18 6V18M6 6L15 12L6 18Z',
  arrow:'M5 19L19 5M6 5H19V18',
  close:'M5 5L19 19M5 19L19 5',
  resume:'M8 5L19 12L8 19Z',
  down:'M5 9L12 16L19 9',
  A:'M1 12H5L8 5L12 19L16 3L19 12H23',
  B:'M2 18L9 6H13L6 18ZM11 18L18 6H22L15 18Z',
  C:'M12 1Q13 11 23 12Q13 13 12 23Q11 13 1 12Q11 11 12 1Z'
};
const icon=k=>'<svg class="'+k+'" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
const rows={
  1:[1,3,'Penang, Malaysia','Chong<br>Boo Chean','Software &amp; Test Engineering Leader'],
  2:[2,8,'Imaging','Through<br>the lens','I work where camera hardware meets software, from drivers to validation.'],
  3:[3,16,'Innovation 01','Colour<br>corruption','I developed software to detect colour errors in video frames.'],
  4:[4,24,'Innovation 02','Frame<br>tearing','My second detector flags two moments appearing in the same frame.'],
  5:[8,58,'Developing people','Passing<br>it on','At Intel, an engineer I coached became a key contributor within a year.']
};
const titles={A:'The Living Signal', B:'The Engineering Core', C:'The Engineering Universe'};

function header(kind,shot) {
  const detail=[6,7].includes(shot);
  let title=shot===1?titles[kind]:'Chong Boo Chean';
  if(detail) title='Professional profile';
  return '<header><b>'+icon(kind)+title+'</b>'+
    (detail?icon('list')+icon('close'):icon('sound')+icon('list'))+'</header>';
}

function reading(shot) {
  return `
    <section class="paper">
      <div class="folio">Intel <i></i> Camera engineering</div>
      <h1>Getting a camera<br><em>driver running</em></h1>
      <p>I enabled a GMSL2 camera driver for a next-generation platform within five days.</p>
      <hr>
      <h2>How I work</h2>
      <p>I use AI to turn an idea into a prototype. Then I test whether it works on the hardware.</p>
      <div class="row">Related engineering work ${icon('down')}</div>
    </section>
    ${shot===7?'<div class="return"><b>'+icon('resume')+'Close &amp; resume</b></div>':''}`;
}

export function letter(kind,shot) {
  const root=document.querySelector('main');
  let html=header(kind,shot);
  if(shot===6||shot===7) html+=reading(shot);
  else {
    const [chapter,time,topic,heading,copy]=rows[shot===8?2:shot];
    const title=heading.replace('<br>','<br><em>')+'</em>';
    if(shot===3||shot===4) {
      html+='<div class="sim">Illustrative simulation</div>';
      html+=shot===3?
        '<div class="pointer colour"><span>Colour shift</span></div>':
        '<div class="pointer tear"><span>Time offset</span></div>';
    }
    const tick=[0,5,11,20,29,37,44,54,64].map(s=>
      '<i style="left:'+s/72*100+'%"></i>').join('');
    html+=`
      <section class="headline">
        <div class="folio"><strong>0${chapter}</strong> / 09<i></i>${topic}</div>
        <h1>${title}</h1><p>${copy}</p>
      </section>
      <footer>
        <div class="time">
          00:${String(time).padStart(2,'0')}
          <div class="rail" style="--t:${time/72*100}%">${tick}</div>01:12
        </div>
        <div class="controls">
          <b>Explore ${icon('arrow')}</b>
          <div>${icon('back')}${icon('pause')}${icon('next')}</div>
        </div>
      </footer>`;
  }
  root.insertAdjacentHTML('beforeend',html);
}
