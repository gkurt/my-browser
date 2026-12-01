import { describe, expect, test } from 'bun:test';
import { KEYS, neighbour } from './keys.ts';

describe('KEYS', () => {
  test('letters share a key, capitals hold Shift', () => {
    expect(KEYS.get('a')).toEqual({ code: 'KeyA', vk: 65, shift: false });
    expect(KEYS.get('A')).toEqual({ code: 'KeyA', vk: 65, shift: true });
  });

  test('shifted digits are the symbols above them', () => {
    expect(KEYS.get('1')).toEqual({ code: 'Digit1', vk: 49, shift: false });
    expect(KEYS.get('!')).toEqual({ code: 'Digit1', vk: 49, shift: true });
    expect(KEYS.get(')')).toEqual({ code: 'Digit0', vk: 48, shift: true });
  });

  test('punctuation and space', () => {
    expect(KEYS.get('?')).toEqual({ code: 'Slash', vk: 191, shift: true });
    expect(KEYS.get(' ')).toEqual({ code: 'Space', vk: 32, shift: false });
  });

  test('no key for emoji or accented letters', () => {
    expect(KEYS.get('é')).toBeUndefined();
    expect(KEYS.get('🙂')).toBeUndefined();
  });
});

describe('neighbour', () => {
  test('a key next door on the same row', () => {
    expect(neighbour('g', () => 0)).toBe('f');
    expect(neighbour('g', () => 0.9)).toBe('h');
  });

  test('row ends only have one neighbour', () => {
    expect(neighbour('q', () => 0)).toBe('w');
    expect(neighbour('p', () => 0.9)).toBe('o');
  });

  test('keeps the case', () => {
    expect(neighbour('G', () => 0)).toBe('F');
  });

  test('null for anything but a letter', () => {
    expect(neighbour('1')).toBeNull();
    expect(neighbour(' ')).toBeNull();
  });
});
