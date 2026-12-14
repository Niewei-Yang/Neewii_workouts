import beijing from './Beijing';
import chengdu from './Chengdu';
import shanghai from './Shanghai';
import tianjin from './Tianjin';
import yibin from './Yibin';

export interface SubwaySource {
  id: string;
  data: string;
  entrances?: string;
  structures?: string;
}

export const subwaySources: SubwaySource[] = [
  beijing,
  chengdu,
  shanghai,
  tianjin,
  yibin,
];
export const subwayAttribution =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors (ODbL)</a>';
