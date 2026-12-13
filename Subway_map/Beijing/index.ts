import data from './beijing-subway.geojson?url';

export const subway = {
  label: { zh: '北京地铁线路图', en: 'Beijing subway map' },
  source: {
    id: 'beijing-subway',
    type: 'geojson',
    data,
    attribution:
      '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors (ODbL)</a>',
  },
} as const;
