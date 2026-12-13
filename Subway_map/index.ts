import beijing from './Beijing';
import chengdu from './Chengdu';

export interface SubwaySource {
  id: string;
  data: string;
  entrances?: string;
  structures?: string;
}

export const subwaySources: SubwaySource[] = [beijing, chengdu];
export const subwayAttribution =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors (ODbL)</a>';
