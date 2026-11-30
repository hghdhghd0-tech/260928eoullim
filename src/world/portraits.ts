import navy from '../assets/portraits/navy.webp';
import blue from '../assets/portraits/blue.webp';
import green from '../assets/portraits/green.webp';
import maroon from '../assets/portraits/maroon.webp';
import grey from '../assets/portraits/grey.webp';
import { SUIT_COLORS } from './data';

/*
 * '다섯 친구' 그림(선생님이 직접 만든 그림)에서 잘라 낸 얼굴 초상화.
 * 학생이 고른 체육복 색과 같은 색 옷을 입은 친구 얼굴을 '나'의 얼굴로 씀.
 */
const BY_ID: Record<string, string> = { navy, blue, green, maroon, grey };

export const portraitFor = (suit?: string | null) => {
  const id = SUIT_COLORS.find((c) => c.color === suit)?.id ?? 'navy';
  return BY_ID[id];
};

export const PORTRAIT_BY_ID = BY_ID;

export const savedSuit = () => {
  try {
    return localStorage.getItem('eoullim_world_suit') || SUIT_COLORS[0].color;
  } catch {
    return SUIT_COLORS[0].color;
  }
};
