const logos = {
  'AVALIAN': ['avalian.png', 'Avalian'],
  'FEDERADA COBERTURA MEDICA': ['federada.png', 'Federada'],
  'MEDICINA ESENCIAL': ['medicina-esencial.png', 'Medicina Esencial'],
  'MEDIFE': ['medife.png', 'Medifé'],
  'NOBIS MEDICAL': ['nobis-medical.png', 'Nobis Medical'],
  'OSDE': ['osde.png', 'OSDE'],
  'PREMEDIC': ['premedic.png', 'Premedic'],
  'PREVENCION SALUD': ['prevencion-salud.svg', 'Prevención Salud'],
  'SANCOR SALUD': ['sancor-salud.png', 'SanCor Salud'],
  'SWISS MEDICAL': ['swiss-medical.png', 'Swiss Medical']
};

export const providerLogo = provider => {
  const logo = logos[String(provider).trim().toUpperCase()];
  return logo ? { src: '/assets/prepagas/' + logo[0], name: logo[1] } : null;
};

export const allProviderLogos = () => Object.keys(logos).map(providerLogo);
