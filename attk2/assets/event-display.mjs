export const eventTitles = {
  spawn:'New realm', realm:'Realm news', rename:'Realm renamed', war:'War', battle:'Battle', truce:'Truce',
  revolt:'Revolt', settle:'New settlement', court:'Court', research:'Research', history:'Historical event',
  event:'World event', victory:'Victory',
};

export function eventSettings(config, type, eventId) {
  const defaults = {display:false, pause:false, seconds:config.durationSeconds ?? 5};
  const override = eventId ? config.eventOverrides?.[eventId] : null;
  return {...defaults, ...config.presentation?.[type], ...override};
}

export function validatePresentation(config) {
  const validDuration = seconds => Number.isFinite(seconds) && seconds > 0 && seconds <= 60;
  if (config.durationSeconds !== undefined && !validDuration(config.durationSeconds)) {
    throw new Error('Presentation duration must be greater than zero and at most 60 seconds.');
  }
  for (const name of ['presentation','eventOverrides']) {
    const rows = config[name];
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) {
      throw new Error(`${name} must be a YAML mapping.`);
    }
    for (const [key,value] of Object.entries(rows)) {
      if (name === 'presentation' && !Object.hasOwn(eventTitles,key)) throw new Error(`Unknown event category: ${key}.`);
      if (!value || typeof value !== 'object' || Array.isArray(value) ||
          ['display','pause'].some(field => field in value && typeof value[field] !== 'boolean') ||
          ('seconds' in value && !validDuration(value.seconds))) {
        throw new Error(`Invalid presentation settings for ${key}.`);
      }
    }
  }
}
