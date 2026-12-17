import {sha256Hex} from '../src/utils/sha256';
import {hashPin} from '../src/services/lock';

test('sha256 matches known vectors', () => {
  expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  expect(sha256Hex('a'.repeat(200))).toHaveLength(64);
});

test('hashPin depends on pin and salt', () => {
  expect(hashPin('1234', 'aa')).toBe(hashPin('1234', 'aa'));
  expect(hashPin('1234', 'aa')).not.toBe(hashPin('1235', 'aa'));
  expect(hashPin('1234', 'aa')).not.toBe(hashPin('1234', 'ab'));
});
