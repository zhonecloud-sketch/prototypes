// Independent editorial decisions. The reader owns all record lookups.
export const duration = 72;
export const chapters = [
  [0, 'Chong Boo Chean'], [5, 'Camera engineering'],
  [11, 'Colour corruption'], [20, 'Frame tearing'], [29, 'AI-assisted delivery'],
  [37, 'Test automation'], [44, 'Quality improvement'], [54, 'Developing people'],
  [64, 'Global connections']
];
export const chapter = t => chapters.findLastIndex(([start]) => t >= start);
export function ramp(a,b,t) {
  const p=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return p*p*(3-2*p);
}

export function words(t) {
  switch (chapter(t)) {
    case 0:
      return ['Penang, Malaysia','Chong','Boo Chean',
        'Software & Test Engineering Leader'];
    case 1:
      return ['Imaging','Through','the lens',
        'I work where camera hardware meets software, from drivers to validation.'];
    case 2:
      return ['Innovation 01','Colour','corruption',
        'I developed software to detect colour errors in video frames.'];
    case 3:
      return t<27 ? ['Innovation 02','Frame','tearing',
        'I built a detector for two moments appearing in one frame.'] :
        ['Two innovations','One scene,','two faults','Colour changes. Timing shifts.'];
    case 4:
      return ['AI-assisted engineering','Within','5 days',
        'I enabled a GMSL2 camera driver for a next-generation platform at Intel.'];
    case 5:
      return ['Intel · Automation','85 tests','automated',
        'I automated manual test cases and validated them at product milestones within two quarters.'];
    case 6:
      return t<49 ? ['Continental Automotive','140+ → 5','',
        'Customer-found defects fell from over 140 to 5 within three years.'] :
        ['Intel · Per week','12 → 4','',
          'Logged defects fell from 12 to 4 per week within two years.'];
    case 7:
      return t<59 ? ['Intel · Coaching','Passing','it on',
        'An engineer I coached became a key contributor within a year.'] :
        ['Continental Automotive','Room to','lead',
          'A validation engineer I supported became a global Project Manager within three years.'];
    case 8:
      if (t>70.6) return words(0);
      return t<68.2 ? ['Global connections','Across','teams',
        'I bring engineering, validation, programmes and customers together.'] :
        ['Let’s connect','Chong','Boo Chean',
          'I lead engineering teams. I build automation. I still write code.'];
  }
}

export function annotation(t) {
  if (t>=11 && t<29) {
    if (t>=27) return 'Reference · Colour · Tear';
    if (t>=13.45 && t<18.92) return 'Colour shift';
    if (t>=21.66 && t<26.43) return 'Time offset';
    return 'Clean frame';
  }
  if (t>=29 && t<37)
    return ['Investigate','Form a hypothesis','Explore with AI','Prototype',
      'Integrate','Validate'][Math.min(5,Math.floor((t-29)/1.22))];
  if (t>=37 && t<41.5) return t<39.5?'Manual sequence':'17 rows × 5 tests';
  if (t>=44 && t<54) return 'Illustrative transition';
  if (t>=64 && t<67.57) return 'Penang · Malaysia';
  return '';
}
